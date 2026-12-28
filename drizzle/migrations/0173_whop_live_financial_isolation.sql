CREATE OR REPLACE FUNCTION public.whop_mode() RETURNS text LANGUAGE sql IMMUTABLE SET search_path='' AS $$ SELECT 'live'::text $$;
CREATE TABLE public.whop_production_control(singleton boolean PRIMARY KEY DEFAULT true CHECK(singleton), money_enabled boolean NOT NULL DEFAULT false, approved_at timestamptz, approval_note text);
GRANT ALL ON public.whop_production_control TO service_role;
ALTER TABLE public.whop_production_control ENABLE ROW LEVEL SECURITY;
INSERT INTO public.whop_production_control(singleton,money_enabled) VALUES(true,false);
CREATE FUNCTION public.live_money_enabled() RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$ SELECT coalesce((SELECT money_enabled AND approved_at IS NOT NULL AND length(btrim(approval_note))>=10 FROM public.whop_production_control WHERE singleton),false) $$;
REVOKE ALL ON FUNCTION public.live_money_enabled() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.live_money_enabled() TO anon,authenticated,service_role;
CREATE FUNCTION public.require_live_money() RETURNS void LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$ BEGIN IF NOT public.live_money_enabled() THEN RAISE EXCEPTION 'Live payments are paused pending founder approval of a controlled production test'; END IF; END $$;
REVOKE ALL ON FUNCTION public.require_live_money() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.require_live_money() TO service_role;
CREATE TABLE public.whop_legacy_profiles(user_id uuid PRIMARY KEY, snapshot jsonb NOT NULL, archived_at timestamptz NOT NULL DEFAULT now(), reason text NOT NULL DEFAULT 'Pre-cutover financial environment not independently verified');
GRANT ALL ON public.whop_legacy_profiles TO service_role;
ALTER TABLE public.whop_legacy_profiles ENABLE ROW LEVEL SECURITY;
INSERT INTO public.whop_legacy_profiles(user_id,snapshot) SELECT user_id,jsonb_build_object('wallet_balance',wallet_balance,'plan',plan,'whop_membership_id',whop_membership_id,'payment_method_on_file',payment_method_on_file,'whop_account_id',whop_account_id,'whop_account_environment',whop_account_environment,'whop_sandbox_account_id',whop_sandbox_account_id,'whop_verification_status',whop_verification_status,'card_reference',(SELECT to_jsonb(m) FROM public.client_payment_methods m WHERE m.user_id=p.user_id)) FROM public.profiles p;
CREATE TRIGGER preserve_whop_legacy_profiles BEFORE UPDATE OR DELETE ON public.whop_legacy_profiles FOR EACH ROW EXECUTE FUNCTION public.preserve_audit_evidence();
CREATE TRIGGER preserve_whop_legacy_profiles_truncate BEFORE TRUNCATE ON public.whop_legacy_profiles FOR EACH STATEMENT EXECUTE FUNCTION public.preserve_audit_evidence();
ALTER TABLE public.profiles ADD COLUMN whop_live_account_confirmed boolean NOT NULL DEFAULT false;
ALTER TABLE public.profiles ALTER COLUMN whop_account_environment SET DEFAULT 'live';
UPDATE public.profiles SET wallet_balance=0,payment_method_on_file=false,plan=CASE WHEN whop_membership_id IS NOT NULL AND NOT EXISTS(SELECT FROM public.user_team_roles r WHERE r.user_id=profiles.user_id) THEN 'free' ELSE plan END,whop_membership_id=NULL;
DO $$ DECLARE t text; BEGIN FOREACH t IN ARRAY ARRAY['tasks','pending_task_posts','earnings_ledger','payout_requests','payout_ledger','task_refunds','hourly_payments','task_extra_charge_payments','client_payment_methods','hourly_projects'] LOOP
 EXECUTE format('ALTER TABLE public.%I ADD COLUMN financial_environment text NOT NULL DEFAULT %L CHECK(financial_environment IN (%L,%L,%L))',t,'quarantine','sandbox','live','quarantine');
 EXECUTE format('ALTER TABLE public.%I ALTER COLUMN financial_environment SET DEFAULT %L',t,'live');
 EXECUTE format('CREATE INDEX %I ON public.%I(financial_environment)',t||'_financial_env_idx',t);
 END LOOP; END $$;
CREATE OR REPLACE FUNCTION public.worker_payout_verified(_user_id uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$ SELECT EXISTS(SELECT FROM public.profiles p JOIN public.user_roles r ON r.user_id=p.user_id WHERE p.user_id=_user_id AND r.role='worker' AND p.whop_account_environment='live' AND p.whop_live_account_confirmed AND p.whop_account_id IS NOT NULL AND p.whop_verification_status='approved' AND p.identity_verification_status='verified') $$;
CREATE FUNCTION public.financial_record_is_live(_table text,_id uuid) RETURNS boolean LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$ DECLARE ok boolean; col text:='id'; BEGIN IF _table NOT IN('tasks','pending_task_posts','payout_requests','task_refunds','hourly_payments','task_extra_charge_payments') THEN RETURN false; END IF; IF _table='task_extra_charge_payments' THEN col:='charge_id'; END IF; EXECUTE format('SELECT financial_environment=%L FROM public.%I WHERE %I=$1','live',_table,col) INTO ok USING _id; RETURN coalesce(ok,false); END $$;
REVOKE ALL ON FUNCTION public.financial_record_is_live(text,uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.financial_record_is_live(text,uuid) TO service_role;
CREATE FUNCTION public.guard_financial_environment() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$ DECLARE j jsonb:=to_jsonb(NEW); env text; BEGIN
 IF TG_OP='UPDATE' AND NEW.financial_environment IS DISTINCT FROM OLD.financial_environment THEN RAISE EXCEPTION 'Financial environment is immutable'; END IF;
 IF TG_OP='INSERT' THEN
  env:=public.whop_mode();
  IF j->>'task_id' IS NOT NULL AND TG_TABLE_NAME<>'pending_task_posts' THEN SELECT financial_environment INTO env FROM public.tasks WHERE id=(j->>'task_id')::uuid; END IF;
  IF TG_TABLE_NAME='payout_ledger' THEN SELECT financial_environment INTO env FROM public.payout_requests WHERE id=(j->>'payout_request_id')::uuid; END IF;
  NEW.financial_environment:=coalesce(env,'quarantine');
 END IF;
 IF TG_TABLE_NAME IN('earnings_ledger','payout_requests','payout_ledger') AND TG_OP='INSERT' THEN
  IF NEW.financial_environment<>'live' THEN RAISE EXCEPTION 'Historical financial records are quarantined'; END IF; PERFORM public.require_live_money();
 END IF;
 IF TG_TABLE_NAME IN('payout_requests','task_refunds','hourly_payments','task_extra_charge_payments') AND TG_OP='UPDATE' THEN
  IF NEW.financial_environment<>'live' THEN RAISE EXCEPTION 'Historical financial records are quarantined'; END IF;
  IF (TG_TABLE_NAME='payout_requests' AND (j->>'status') IS DISTINCT FROM (to_jsonb(OLD)->>'status')) OR (TG_TABLE_NAME='task_refunds' AND j->>'status'='completed') OR (TG_TABLE_NAME='hourly_payments' AND j->>'state'='paid') OR (TG_TABLE_NAME='task_extra_charge_payments' AND j->>'paid_at' IS NOT NULL) THEN PERFORM public.require_live_money(); END IF;
 END IF;
 IF TG_TABLE_NAME='tasks' AND ((TG_OP='INSERT' AND NEW.paid_at IS NOT NULL) OR (TG_OP='UPDATE' AND (NEW.paid_at IS DISTINCT FROM OLD.paid_at OR NEW.payment_reference IS DISTINCT FROM OLD.payment_reference OR NEW.received_payment_amount IS DISTINCT FROM OLD.received_payment_amount))) THEN
  IF NEW.financial_environment<>'live' THEN RAISE EXCEPTION 'Historical project funding is quarantined'; END IF; PERFORM public.require_live_money();
 END IF;
 RETURN NEW; END $$;
DO $$ DECLARE t text; BEGIN FOREACH t IN ARRAY ARRAY['tasks','pending_task_posts','earnings_ledger','payout_requests','payout_ledger','task_refunds','hourly_payments','task_extra_charge_payments','client_payment_methods','hourly_projects'] LOOP EXECUTE format('CREATE TRIGGER aa_financial_environment BEFORE INSERT OR UPDATE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.guard_financial_environment()',t); END LOOP; END $$;
CREATE FUNCTION public.guard_live_profile_finances() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$ BEGIN IF NEW.wallet_balance IS DISTINCT FROM OLD.wallet_balance THEN PERFORM public.require_live_money(); END IF; IF NEW.whop_live_account_confirmed IS DISTINCT FROM OLD.whop_live_account_confirmed AND coalesce((select auth.role()),'') NOT IN('service_role','') THEN RAISE EXCEPTION 'Only the payout provider can confirm a production account'; END IF; RETURN NEW; END $$;
CREATE TRIGGER aa_live_profile_finances BEFORE UPDATE ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.guard_live_profile_finances();
CREATE FUNCTION public.guard_hourly_project_environment() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$ BEGIN IF NOT EXISTS(SELECT FROM public.hourly_projects p JOIN public.tasks t ON t.id=NEW.task_id WHERE p.id=NEW.project_id AND p.financial_environment='live' AND t.financial_environment='live') THEN RAISE EXCEPTION 'Historical hourly budgets are quarantined; create a new live project'; END IF; RETURN NEW; END $$;
CREATE TRIGGER aa_hourly_project_environment BEFORE INSERT ON public.hourly_assignments FOR EACH ROW EXECUTE FUNCTION public.guard_hourly_project_environment();
DO $$ DECLARE fn text; def text; BEGIN FOREACH fn IN ARRAY ARRAY['credit_approved_task_wallet','credit_completed_extra_charges'] LOOP SELECT pg_get_functiondef(p.oid) INTO def FROM pg_proc p WHERE p.pronamespace='public'::regnamespace AND p.proname=fn; IF def IS NULL THEN RAISE EXCEPTION 'Expected financial trigger missing: %',fn; END IF; def:=regexp_replace(def,'BEGIN','BEGIN IF NEW.financial_environment<>''live'' THEN RETURN NEW; END IF;'); EXECUTE def; END LOOP; END $$;
CREATE TABLE public.whop_event_receipts(event_id text PRIMARY KEY,event_type text NOT NULL,event_timestamp timestamptz,body_hash text NOT NULL,state text NOT NULL CHECK(state IN('processing','processed','failed')),lease_until timestamptz NOT NULL,attempts integer NOT NULL DEFAULT 1,created_at timestamptz NOT NULL DEFAULT now(),processed_at timestamptz);
GRANT ALL ON public.whop_event_receipts TO service_role;
ALTER TABLE public.whop_event_receipts ENABLE ROW LEVEL SECURITY;
CREATE FUNCTION public.claim_whop_event(_id text,_type text,_timestamp timestamptz,_hash text) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$ DECLARE r public.whop_event_receipts; BEGIN INSERT INTO public.whop_event_receipts(event_id,event_type,event_timestamp,body_hash,state,lease_until) VALUES(_id,_type,_timestamp,_hash,'processing',now()+interval '2 minutes') ON CONFLICT DO NOTHING; IF FOUND THEN RETURN true; END IF; SELECT * INTO r FROM public.whop_event_receipts WHERE event_id=_id FOR UPDATE; IF r.body_hash<>_hash OR r.event_type<>_type THEN RAISE EXCEPTION 'Webhook delivery identity mismatch'; END IF; IF r.state='processed' OR (r.state='processing' AND r.lease_until>now()) THEN RETURN false; END IF; UPDATE public.whop_event_receipts SET state='processing',lease_until=now()+interval '2 minutes',attempts=attempts+1 WHERE event_id=_id; RETURN true; END $$;
CREATE FUNCTION public.finish_whop_event(_id text,_ok boolean) RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path='' AS $$ UPDATE public.whop_event_receipts SET state=CASE WHEN _ok THEN 'processed' ELSE 'failed' END,lease_until=now(),processed_at=CASE WHEN _ok THEN now() END WHERE event_id=_id $$;
REVOKE ALL ON FUNCTION public.claim_whop_event(text,text,timestamptz,text),public.finish_whop_event(text,boolean) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.claim_whop_event(text,text,timestamptz,text),public.finish_whop_event(text,boolean) TO service_role;
CREATE TABLE public.whop_payment_references(reference text PRIMARY KEY,target_kind text NOT NULL,target_id uuid NOT NULL,financial_environment text NOT NULL DEFAULT 'live' CHECK(financial_environment='live'),created_at timestamptz NOT NULL DEFAULT now());
GRANT ALL ON public.whop_payment_references TO service_role;
ALTER TABLE public.whop_payment_references ENABLE ROW LEVEL SECURITY;
CREATE FUNCTION public.claim_whop_payment(_reference text,_kind text,_id uuid) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$ DECLARE r public.whop_payment_references; BEGIN PERFORM public.require_live_money(); INSERT INTO public.whop_payment_references(reference,target_kind,target_id) VALUES(_reference,_kind,_id) ON CONFLICT DO NOTHING; SELECT * INTO r FROM public.whop_payment_references WHERE reference=_reference FOR UPDATE; IF r.target_kind IS DISTINCT FROM _kind OR r.target_id IS DISTINCT FROM _id THEN RAISE EXCEPTION 'Payment reference already belongs to another transaction'; END IF; RETURN true; END $$;
REVOKE ALL ON FUNCTION public.claim_whop_payment(text,text,uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.claim_whop_payment(text,text,uuid) TO service_role;
CREATE TRIGGER preserve_whop_payment_references BEFORE UPDATE OR DELETE ON public.whop_payment_references FOR EACH ROW EXECUTE FUNCTION public.preserve_audit_evidence();
CREATE TRIGGER preserve_whop_payment_references_truncate BEFORE TRUNCATE ON public.whop_payment_references FOR EACH STATEMENT EXECUTE FUNCTION public.preserve_audit_evidence();