CREATE TABLE public.whop_financial_holds(reference text PRIMARY KEY,worker_id uuid REFERENCES public.profiles(user_id),task_id uuid REFERENCES public.tasks(id),active boolean NOT NULL DEFAULT true,reason text NOT NULL,updated_at timestamptz NOT NULL DEFAULT now());
GRANT ALL ON public.whop_financial_holds TO service_role;
ALTER TABLE public.whop_financial_holds ENABLE ROW LEVEL SECURITY;
CREATE INDEX whop_holds_worker_idx ON public.whop_financial_holds(worker_id) WHERE active;
CREATE INDEX whop_holds_task_idx ON public.whop_financial_holds(task_id);
CREATE TABLE public.whop_financial_hold_events(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),reference text NOT NULL REFERENCES public.whop_financial_holds(reference),worker_id uuid,task_id uuid,active boolean NOT NULL,reason text NOT NULL,recorded_at timestamptz NOT NULL DEFAULT now());
GRANT SELECT,INSERT ON public.whop_financial_hold_events TO service_role;
ALTER TABLE public.whop_financial_hold_events ENABLE ROW LEVEL SECURITY;
CREATE INDEX whop_hold_events_reference_idx ON public.whop_financial_hold_events(reference);
CREATE TRIGGER preserve_whop_hold_events BEFORE UPDATE OR DELETE ON public.whop_financial_hold_events FOR EACH ROW EXECUTE FUNCTION public.preserve_audit_evidence();
CREATE TRIGGER preserve_whop_hold_events_truncate BEFORE TRUNCATE ON public.whop_financial_hold_events FOR EACH STATEMENT EXECUTE FUNCTION public.preserve_audit_evidence();
CREATE FUNCTION public.set_whop_financial_hold(_reference text,_worker_id uuid,_task_id uuid,_active boolean,_reason text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$ BEGIN
 PERFORM pg_advisory_xact_lock(610026);
 IF length(coalesce(_reference,'')) NOT BETWEEN 5 AND 160 OR length(coalesce(_reason,'')) NOT BETWEEN 5 AND 500 OR _active IS NULL THEN RAISE EXCEPTION 'Invalid financial hold'; END IF;
 IF _task_id IS NOT NULL AND NOT EXISTS(SELECT FROM public.tasks WHERE id=_task_id AND financial_environment='live') THEN RAISE EXCEPTION 'Historical financial records are quarantined';END IF;
 IF _worker_id IS NOT NULL THEN PERFORM 1 FROM public.profiles WHERE user_id=_worker_id FOR UPDATE;END IF;
 INSERT INTO public.whop_financial_holds(reference,worker_id,task_id,active,reason) VALUES(_reference,_worker_id,_task_id,_active,_reason) ON CONFLICT(reference) DO UPDATE SET worker_id=EXCLUDED.worker_id,task_id=EXCLUDED.task_id,active=EXCLUDED.active,reason=EXCLUDED.reason,updated_at=now();
 INSERT INTO public.whop_financial_hold_events(reference,worker_id,task_id,active,reason) VALUES(_reference,_worker_id,_task_id,_active,_reason);
END $$;
REVOKE ALL ON FUNCTION public.set_whop_financial_hold(text,uuid,uuid,boolean,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.set_whop_financial_hold(text,uuid,uuid,boolean,text) TO service_role;
CREATE FUNCTION public.assert_worker_financial_clearance(_worker_id uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$ BEGIN
 IF EXISTS(SELECT FROM public.whop_financial_holds h WHERE h.active AND (h.worker_id IS NULL OR h.worker_id=_worker_id OR EXISTS(SELECT FROM public.tasks t WHERE t.id=h.task_id AND t.locked_by=_worker_id))) OR EXISTS(SELECT FROM public.tasks WHERE financial_environment='live' AND locked_by=_worker_id AND status='disputed') THEN RAISE EXCEPTION 'Disputed or restricted funds require financial reconciliation before withdrawal';END IF;
END $$;
REVOKE ALL ON FUNCTION public.assert_worker_financial_clearance(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.assert_worker_financial_clearance(uuid) TO service_role;
CREATE FUNCTION public.worker_available_earned_balance(_worker_id uuid) RETURNS numeric LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$ SELECT greatest(0,coalesce((SELECT sum(amount) FROM public.earnings_ledger WHERE worker_id=_worker_id AND financial_environment='live'),0)+coalesce((SELECT sum(gross_amount-worker_fee) FROM public.task_extra_charge_payments WHERE worker_id=_worker_id AND financial_environment='live' AND credited_at IS NOT NULL AND paid_at IS NOT NULL),0)-coalesce((SELECT sum(amount) FROM public.payout_requests WHERE worker_id=_worker_id AND financial_environment='live' AND status NOT IN('failed','recovered')),0)) $$;
REVOKE ALL ON FUNCTION public.worker_available_earned_balance(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.worker_available_earned_balance(uuid) TO service_role;
CREATE FUNCTION public.worker_funding_references(_worker_id uuid) RETURNS text[] LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$ SELECT coalesce(array_agg(DISTINCT ref) FILTER(WHERE ref IS NOT NULL),'{}'::text[]) FROM (
 SELECT t.payment_reference ref FROM public.tasks t WHERE t.financial_environment='live' AND t.pricing_type<>'hourly' AND EXISTS(SELECT FROM public.earnings_ledger e WHERE e.task_id=t.id AND e.worker_id=_worker_id AND e.financial_environment='live')
 UNION ALL SELECT p.reference FROM public.hourly_payments p JOIN public.tasks t ON t.id=p.task_id WHERE p.financial_environment='live' AND p.state='paid' AND EXISTS(SELECT FROM public.earnings_ledger e WHERE e.task_id=t.id AND e.worker_id=_worker_id AND e.financial_environment='live')
 UNION ALL SELECT p.payment_reference FROM public.task_extra_charge_payments p WHERE p.worker_id=_worker_id AND p.financial_environment='live' AND p.paid_at IS NOT NULL AND p.credited_at IS NOT NULL) q $$;
REVOKE ALL ON FUNCTION public.worker_funding_references(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.worker_funding_references(uuid) TO service_role;
CREATE OR REPLACE FUNCTION public.request_withdrawal(_amount numeric) RETURNS public.payout_requests LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$ DECLARE p public.profiles;result public.payout_requests;BEGIN
 PERFORM public.require_live_money(); PERFORM pg_advisory_xact_lock(610026);
 IF (SELECT auth.uid()) IS NULL OR NOT EXISTS(SELECT FROM public.user_roles WHERE user_id=(SELECT auth.uid()) AND role='worker') THEN RAISE EXCEPTION 'Workers only';END IF;
 IF _amount IS NULL OR _amount::text IN('NaN','Infinity','-Infinity') OR _amount<>round(_amount,2) THEN RAISE EXCEPTION 'Enter a USD amount with no more than two decimals';END IF;
 IF _amount<10 THEN RAISE EXCEPTION 'The minimum withdrawal is $10.00';END IF;
 SELECT * INTO p FROM public.profiles WHERE user_id=(SELECT auth.uid()) FOR UPDATE;
 IF NOT FOUND OR NOT public.worker_payout_verified(p.user_id) THEN RAISE EXCEPTION 'Complete live payout verification before withdrawing funds';END IF;
 IF p.access_revoked OR p.deactivated_at IS NOT NULL THEN RAISE EXCEPTION 'Your account is not active';END IF;
 PERFORM public.assert_worker_financial_clearance(p.user_id);
 IF EXISTS(SELECT FROM public.payout_requests WHERE worker_id=p.user_id AND status='pending') THEN RAISE EXCEPTION 'A withdrawal is already being started. Please wait a moment.';END IF;
 IF _amount>p.wallet_balance OR _amount>public.worker_available_earned_balance(p.user_id) THEN RAISE EXCEPTION 'Amount exceeds your available earned balance';END IF;
 UPDATE public.profiles SET wallet_balance=wallet_balance-_amount WHERE user_id=p.user_id;
 INSERT INTO public.payout_requests(worker_id,amount,payout_preference) VALUES(p.user_id,_amount,p.payout_preference) RETURNING * INTO result;
 INSERT INTO public.payout_ledger(payout_request_id,worker_id,entry_type,from_status,to_status,amount,wallet_delta) VALUES(result.id,result.worker_id,'reserve',NULL,'pending',result.amount,-result.amount);
 RETURN result; END $$;
CREATE FUNCTION public.hold_disputed_task_funds() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$ BEGIN
 IF NEW.financial_environment='live' AND NEW.status='disputed' AND OLD.status IS DISTINCT FROM NEW.status THEN
 PERFORM public.set_whop_financial_hold('task:'||NEW.id::text,NEW.locked_by,NEW.id,true,'Task dispute requires financial reconciliation; a recorded decision alone does not release funds');END IF;RETURN NEW;END $$;
CREATE TRIGGER hold_disputed_task_funds BEFORE UPDATE OF status ON public.tasks FOR EACH ROW EXECUTE FUNCTION public.hold_disputed_task_funds();
CREATE OR REPLACE FUNCTION public.sync_worker_whop_identity() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$ BEGIN
 IF EXISTS(SELECT FROM public.user_roles WHERE user_id=NEW.user_id AND role='worker') THEN
 NEW.identity_verification_status:=CASE WHEN NEW.whop_account_environment=public.whop_mode() AND NEW.whop_live_account_confirmed AND NEW.whop_account_id IS NOT NULL AND NEW.whop_verification_status='approved' THEN 'verified' ELSE 'unverified' END;
 NEW.verification_status:=CASE WHEN NEW.identity_verification_status='verified' THEN 'verified'::public.verification_status ELSE 'unverified'::public.verification_status END;END IF;RETURN NEW;END $$;
CREATE OR REPLACE FUNCTION public.confirm_pro_payment_internal(_user_id uuid,_active boolean) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$ BEGIN PERFORM public.require_live_money();UPDATE public.profiles SET plan=CASE WHEN _active THEN 'pro' ELSE 'free' END WHERE user_id=_user_id;END $$;
REVOKE ALL ON FUNCTION public.confirm_pro_payment_internal(uuid,boolean) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.confirm_pro_payment_internal(uuid,boolean) TO service_role;