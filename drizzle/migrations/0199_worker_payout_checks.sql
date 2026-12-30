-- Existing links remain intact. No pre-migration evidence grants new work.
ALTER TABLE public.profiles
 ADD COLUMN payout_check_version bigint NOT NULL DEFAULT 0,
 ADD COLUMN payout_check_started_at timestamptz,
 ADD COLUMN payout_account_state text NOT NULL DEFAULT 'unknown'
   CHECK (payout_account_state IN ('unknown','checking','active','restricted','deleted')),
 ADD COLUMN payout_method_status text CHECK (payout_method_status IN ('created','active'));

-- Privileged writes use fixed-path definer functions. The old account hold namespace
-- is reserved for independent restrictions, including all pre-upgrade holds.
ALTER TABLE public.whop_financial_holds ADD COLUMN hold_revision uuid NOT NULL DEFAULT gen_random_uuid();
REVOKE INSERT,UPDATE,DELETE,TRUNCATE ON public.whop_financial_holds,public.whop_financial_hold_events
 FROM PUBLIC,anon,authenticated,service_role;

ALTER FUNCTION public.set_whop_financial_hold(text,uuid,uuid,boolean,text) RENAME TO write_hold_internal;
REVOKE ALL ON FUNCTION public.write_hold_internal(text,uuid,uuid,boolean,text) FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION public.guard_hold_revision() RETURNS trigger LANGUAGE plpgsql SET search_path='' AS $$
BEGIN
 IF TG_OP='UPDATE' AND OLD.active AND
    (NEW.reference,NEW.scope,NEW.worker_id,NEW.task_id) IS DISTINCT FROM
    (OLD.reference,OLD.scope,OLD.worker_id,OLD.task_id) THEN
   RAISE EXCEPTION 'An active restriction cannot be reassigned';
 END IF;
 NEW.hold_revision:=gen_random_uuid();
 RETURN NEW;
END $$;
CREATE TRIGGER guard_hold_revision BEFORE INSERT OR UPDATE ON public.whop_financial_holds
 FOR EACH ROW EXECUTE FUNCTION public.guard_hold_revision();

CREATE FUNCTION public.set_whop_financial_hold(_reference text,_worker_id uuid,_task_id uuid,_active boolean,_reason text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF _active IS NOT TRUE OR _reference LIKE 'clearance:%' THEN
   RAISE EXCEPTION 'Use the authorised versioned transition for this restriction';
 END IF;
 PERFORM public.write_hold_internal(_reference,_worker_id,_task_id,true,_reason);
END $$;
REVOKE ALL ON FUNCTION public.set_whop_financial_hold(text,uuid,uuid,boolean,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.set_whop_financial_hold(text,uuid,uuid,boolean,text) TO service_role;

-- Only an authoritative dispute win can release this exact provider hold.
CREATE FUNCTION public.transition_whop_dispute(_reference text,_worker_id uuid,_task_id uuid,_active boolean,_reason text,_expected uuid)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE revision uuid;
BEGIN
 PERFORM pg_advisory_xact_lock(610026);
 IF _reference !~ '^provider:(dspt|dspa)_[A-Za-z0-9]+$' OR _active IS NULL THEN RAISE EXCEPTION 'Invalid dispute'; END IF;
 IF NOT _active AND (_reference !~ '^provider:dspt_' OR NOT EXISTS(
   SELECT FROM public.whop_financial_holds WHERE reference=_reference AND hold_revision=_expected AND active
    AND scope='worker' AND worker_id IS NOT DISTINCT FROM _worker_id AND task_id IS NOT DISTINCT FROM _task_id
 )) THEN RAISE EXCEPTION 'Dispute restriction changed'; END IF;
 PERFORM public.write_hold_internal(_reference,_worker_id,_task_id,_active,_reason);
 SELECT hold_revision INTO revision FROM public.whop_financial_holds WHERE reference=_reference;
 RETURN revision;
END $$;
REVOKE ALL ON FUNCTION public.transition_whop_dispute(text,uuid,uuid,boolean,text,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.transition_whop_dispute(text,uuid,uuid,boolean,text,uuid) TO service_role;

-- Owner-only after independent finance review. The application cannot release account holds.
CREATE FUNCTION public.release_reviewed_account_hold(_reference text,_expected uuid,_reason text)
RETURNS void LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE h public.whop_financial_holds%ROWTYPE;
BEGIN
 PERFORM pg_advisory_xact_lock(610026);
 SELECT * INTO h FROM public.whop_financial_holds WHERE reference=_reference AND active
   AND reference ~ '^account:biz_[A-Za-z0-9]+$' AND hold_revision=_expected AND scope='worker' AND task_id IS NULL FOR UPDATE;
 IF NOT FOUND OR length(btrim(coalesce(_reason,'')))<10 THEN RAISE EXCEPTION 'Review and current revision required'; END IF;
 PERFORM public.write_hold_internal(_reference,h.worker_id,NULL,false,_reason);
END $$;
REVOKE ALL ON FUNCTION public.release_reviewed_account_hold(text,uuid,text) FROM PUBLIC,anon,authenticated,service_role;

-- Never let a company review take ownership of a worker or clearance restriction.
ALTER FUNCTION public.record_whop_company_review(text,text) RENAME TO record_company_internal;
REVOKE ALL ON FUNCTION public.record_company_internal(text,text) FROM PUBLIC,anon,authenticated,service_role;
CREATE FUNCTION public.record_whop_company_review(_reference text,_reason text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF _reference !~ '^provider:(dspt|dspa)_[A-Za-z0-9]+$' THEN RAISE EXCEPTION 'Invalid company dispute'; END IF;
 PERFORM public.record_company_internal(_reference,_reason);
END $$;
REVOKE ALL ON FUNCTION public.record_whop_company_review(text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.record_whop_company_review(text,text) TO service_role;

CREATE FUNCTION public.guard_worker_check() RETURNS trigger LANGUAGE plpgsql SET search_path='' AS $$
BEGIN
 IF TG_OP='UPDATE' AND OLD.payout_account_state='deleted' AND
   (NEW.payout_account_state <> 'deleted' OR NEW.whop_live_account_confirmed OR
    NEW.whop_account_id IS DISTINCT FROM OLD.whop_account_id OR NEW.whop_account_environment IS DISTINCT FROM OLD.whop_account_environment)
 THEN RAISE EXCEPTION 'Deleted account requires separate authorised recovery'; END IF;
 -- The invoker trigger sees the migration owner only inside reviewed definer operations.
 IF current_user <> pg_get_userbyid((SELECT proowner FROM pg_proc WHERE oid='public.guard_worker_check()'::regprocedure)) THEN
   IF TG_OP='INSERT' AND (NEW.whop_account_id IS NOT NULL OR NEW.whop_live_account_confirmed
       OR NEW.whop_verification_status<>'not_started' OR NEW.identity_verification_status<>'unverified'
       OR NEW.whop_verified_at IS NOT NULL OR NEW.payout_check_version<>0 OR NEW.payout_account_state<>'unknown'
       OR NEW.payout_check_started_at IS NOT NULL OR NEW.payout_method_status IS NOT NULL
       OR NEW.payout_method_saved_at IS NOT NULL OR NEW.payout_eligibility_status IS NOT NULL) THEN
     RAISE EXCEPTION 'Only the payout transition can supply provider evidence';
   END IF;
   IF TG_OP='UPDATE' AND
    (NEW.whop_account_id,NEW.whop_account_environment,NEW.whop_live_account_confirmed,NEW.whop_verification_status,
     NEW.identity_verification_status,NEW.verification_status,NEW.whop_verified_at,NEW.payout_method_saved_at,
     NEW.payout_check_version,NEW.payout_account_state,NEW.payout_check_started_at,NEW.payout_method_status,
     NEW.payout_eligibility_status,NEW.payout_eligibility_checked_at,NEW.payout_eligibility_reasons)
    IS DISTINCT FROM
    (OLD.whop_account_id,OLD.whop_account_environment,OLD.whop_live_account_confirmed,OLD.whop_verification_status,
     OLD.identity_verification_status,OLD.verification_status,OLD.whop_verified_at,OLD.payout_method_saved_at,
     OLD.payout_check_version,OLD.payout_account_state,OLD.payout_check_started_at,OLD.payout_method_status,
     OLD.payout_eligibility_status,OLD.payout_eligibility_checked_at,OLD.payout_eligibility_reasons)
   THEN RAISE EXCEPTION 'Only the payout transition may update provider evidence'; END IF;
 END IF;
 IF TG_OP='UPDATE' AND OLD.payout_account_state<>'deleted' AND
    ((NEW.country,NEW.state) IS DISTINCT FROM (OLD.country,OLD.state) OR
     (OLD.payout_account_state<>'checking' AND (NEW.whop_account_id,NEW.whop_account_environment)
       IS DISTINCT FROM (OLD.whop_account_id,OLD.whop_account_environment))) THEN
   NEW.payout_check_version := OLD.payout_check_version+1;
   NEW.payout_account_state := 'unknown';
   NEW.payout_method_status := NULL;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER guard_worker_check BEFORE INSERT OR UPDATE ON public.profiles
 FOR EACH ROW EXECUTE FUNCTION public.guard_worker_check();

REVOKE ALL ON FUNCTION public.guard_worker_check(),public.guard_hold_revision() FROM PUBLIC,anon,authenticated,service_role;
-- Invalidate outstanding checks on independent restrictions. Clearing a hold
-- cannot make previously issued evidence valid again.
CREATE FUNCTION public.invalidate_held_worker() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF NEW.scope='worker' AND NEW.reference NOT LIKE 'clearance:%' THEN
   UPDATE public.profiles SET payout_check_version=payout_check_version+1,
      payout_account_state=CASE WHEN payout_account_state='restricted' THEN 'restricted' ELSE 'unknown' END,
      payout_method_status=NULL,payout_check_started_at=NULL
   WHERE (user_id=NEW.worker_id OR 'account:'||whop_account_id=NEW.reference)
     AND payout_account_state<>'deleted';
 END IF;
 RETURN NULL;
END $$;
REVOKE ALL ON FUNCTION public.invalidate_held_worker() FROM PUBLIC,anon,authenticated,service_role;
CREATE TRIGGER invalidate_held_worker AFTER INSERT OR UPDATE ON public.whop_financial_holds
 FOR EACH ROW EXECUTE FUNCTION public.invalidate_held_worker();
CREATE TRIGGER ring_worker_check AFTER UPDATE OF payout_account_state,payout_method_status ON public.profiles
 FOR EACH ROW EXECUTE FUNCTION public.ring_users('user_id');
CREATE TRIGGER ring_worker_hold AFTER INSERT OR UPDATE ON public.whop_financial_holds
 FOR EACH ROW EXECUTE FUNCTION public.ring_users('worker_id');

-- No network I/O inside a transaction. Lock in the same order as set_whop_financial_hold.
CREATE FUNCTION public.worker_payout_check(_worker uuid,_account text,_operation text,_version bigint,_fields jsonb)
RETURNS bigint LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE p public.profiles%ROWTYPE; v bigint; approved boolean; enabled boolean;
BEGIN
 PERFORM pg_advisory_xact_lock(610026);
 SELECT * INTO p FROM public.profiles WHERE user_id=_worker FOR UPDATE;
 IF NOT FOUND OR p.whop_account_id IS DISTINCT FROM _account THEN RETURN NULL; END IF;
 v := p.payout_check_version;
 IF _operation='delete' AND _account IS NOT NULL AND p.whop_account_environment='live' THEN
   IF p.payout_account_state='deleted' THEN RETURN v; END IF;
   UPDATE public.profiles SET payout_check_version=v+1,payout_account_state='deleted',
     whop_live_account_confirmed=false,whop_verification_status='rejected',identity_verification_status='unverified',
     whop_verified_at=NULL,payout_method_status=NULL,payout_method_saved_at=NULL WHERE user_id=_worker;
   PERFORM public.write_hold_internal('clearance:'||_account,_worker,NULL,true,'Whop account deleted');
   RETURN v+1;
 END IF;
 -- Old handlers cleared confirmation and rejected identity on deletion without a tombstone.
 IF p.payout_account_state='deleted' OR
    (p.whop_account_environment='live' AND _account IS NOT NULL AND NOT p.whop_live_account_confirmed
     AND p.whop_verification_status='rejected') THEN RETURN NULL; END IF;
 IF _operation IN ('begin','event') THEN
   IF (p.country,p.state) IS DISTINCT FROM (_fields->>'country',_fields->>'state') THEN RETURN NULL; END IF;
   -- One lease for visible browsers. Safety events always preempt status reads.
   -- 2 minutes covers country (25s), account discovery and lookup (20s each)
   -- and destination pagination (25s), with time for storage and transport.
   IF _operation='begin' AND _fields->>'coordinate'='true' THEN
     IF p.payout_account_state='unknown' AND p.payout_check_started_at>clock_timestamp()-interval '1 minute' AND p.whop_account_id IS NOT NULL THEN RETURN -v; END IF;
     IF p.payout_account_state='checking' AND p.payout_check_started_at>clock_timestamp()-interval '2 minutes' THEN RETURN -v; END IF;
     IF p.payout_account_state='active' AND p.payout_method_status IS NOT NULL
       AND _fields->>'reuse'='true' AND p.payout_check_started_at>clock_timestamp()-interval '1 minute'
       AND public.worker_payout_verified(_worker) THEN RETURN -v; END IF;
   END IF;
   UPDATE public.profiles SET payout_check_version=v+1,payout_account_state='checking',
     payout_check_started_at=clock_timestamp(),payout_method_status=NULL WHERE user_id=_worker;
   IF _operation='event' THEN
     PERFORM public.write_hold_internal('clearance:'||_account,_worker,NULL,true,'Awaiting authoritative Whop response');
   END IF;
   RETURN v+1;
 END IF;
 IF _version IS DISTINCT FROM v OR p.payout_account_state<>'checking'
    OR p.payout_check_started_at IS NULL OR p.payout_check_started_at<=clock_timestamp()-interval '10 minutes'
 THEN RETURN NULL; END IF;
 IF _operation='country' THEN
   UPDATE public.profiles SET payout_eligibility_status=public.payout_country_status(country,state),
     payout_eligibility_reasons=ARRAY(SELECT jsonb_array_elements_text(_fields->'payout_eligibility_reasons')),
     payout_eligibility_checked_at=clock_timestamp() WHERE user_id=_worker;
   RETURN v;
 END IF;
 IF _operation='empty' AND _account IS NULL THEN
   UPDATE public.profiles SET payout_account_state='unknown' WHERE user_id=_worker;
   RETURN v;
 END IF;
 IF _operation='adopt' AND (_account IS NULL OR p.whop_account_environment<>'live')
    AND _fields->>'id' ~ '^biz_[A-Za-z0-9]+$' THEN
   UPDATE public.profiles SET whop_account_id=_fields->>'id',whop_account_environment=_fields->>'mode',
     whop_live_account_confirmed=false,whop_verification_status='not_started',identity_verification_status='unverified',
     whop_verified_at=NULL,payout_method_saved_at=NULL WHERE user_id=_worker;
   RETURN v;
 END IF;
 IF _operation IS DISTINCT FROM 'finish' OR _account IS NULL OR p.whop_account_environment IS DISTINCT FROM (_fields->>'mode')
 THEN RETURN NULL; END IF;
 approved := coalesce(_fields->>'identity'='approved',false);
 enabled := coalesce(_fields->'enabled'='true'::jsonb,false);
 UPDATE public.profiles SET whop_live_account_confirmed=true,whop_verification_status=_fields->>'identity',
   identity_verification_status=CASE WHEN approved THEN 'verified' ELSE 'unverified' END,
   whop_verified_at=CASE WHEN approved THEN clock_timestamp() END,
   payout_account_state=CASE WHEN NOT enabled THEN 'restricted'
     WHEN _fields->>'method_check'='unavailable' THEN 'unknown' ELSE 'active' END,
   payout_method_status=_fields->>'method',
   payout_method_saved_at=CASE WHEN _fields->>'method' IS NOT NULL THEN clock_timestamp() END
 WHERE user_id=_worker;
 -- Only the version that started this check may change its own clearance marker.
 IF NOT (enabled AND approved) OR (coalesce(_fields->>'method_check','ok')='ok' AND EXISTS(SELECT FROM public.whop_financial_holds WHERE reference='clearance:'||_account AND active)) THEN
   PERFORM public.write_hold_internal('clearance:'||_account,_worker,NULL,NOT (enabled AND approved),'Authoritative Whop account eligibility');
 END IF;
 RETURN v;
END $$;
REVOKE ALL ON FUNCTION public.worker_payout_check(uuid,text,text,bigint,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.worker_payout_check(uuid,text,text,bigint,jsonb) TO service_role;

-- Bound by the existing visible-account refresh period, measured from before provider I/O.
CREATE OR REPLACE FUNCTION public.worker_payout_verified(_user_id uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT public.worker_whop_approved(_user_id) AND EXISTS(
   SELECT FROM public.profiles p WHERE p.user_id=_user_id AND p.payout_account_state='active'
   AND p.payout_method_status IN ('created','active')
   AND p.payout_check_started_at > statement_timestamp()-interval '10 minutes'
   AND p.payout_method_saved_at BETWEEN p.payout_check_started_at AND statement_timestamp()
   AND public.payout_country_status(p.country,p.state)='eligible'
   AND NOT EXISTS(SELECT FROM public.whop_financial_holds h WHERE h.active AND h.scope='worker'
     AND (h.worker_id IS NULL OR h.worker_id=_user_id OR h.reference='account:'||p.whop_account_id
       OR EXISTS(SELECT FROM public.tasks t WHERE t.id=h.task_id AND t.locked_by=_user_id)))
   AND NOT EXISTS(SELECT FROM public.tasks WHERE financial_environment='live' AND locked_by=_user_id AND status='disputed'))
$$;

-- Final assignment boundary, including quote acceptance after an earlier offer.
-- Do not requalify existing work when an existing assignment is edited or cleared.
CREATE FUNCTION public.guard_new_worker_assignment() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE worker uuid;
BEGIN
 IF TG_TABLE_NAME='tasks' THEN
   IF NEW.financial_environment IS DISTINCT FROM 'live' THEN RETURN NEW; END IF;
   worker:=NEW.locked_by;
   IF TG_OP='UPDATE' AND OLD.locked_by IS NOT DISTINCT FROM worker THEN RETURN NEW; END IF;
 ELSE
   worker:=NEW.accepted_worker_id;
   IF TG_OP='UPDATE' AND OLD.accepted_worker_id IS NOT DISTINCT FROM worker THEN RETURN NEW; END IF;
 END IF;
 IF worker IS NULL THEN RETURN NEW; END IF;
 PERFORM 1 FROM public.profiles WHERE user_id=worker FOR SHARE;
 IF NOT public.worker_payout_verified(worker) THEN RAISE EXCEPTION 'Current worker payout clearance required'; END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.guard_new_worker_assignment() FROM PUBLIC,anon,authenticated,service_role;
CREATE TRIGGER guard_new_worker_assignment BEFORE INSERT OR UPDATE OF locked_by ON public.tasks
 FOR EACH ROW EXECUTE FUNCTION public.guard_new_worker_assignment();
CREATE TRIGGER guard_quote_assignment BEFORE INSERT OR UPDATE OF accepted_worker_id ON public.quote_requests
 FOR EACH ROW EXECUTE FUNCTION public.guard_new_worker_assignment();

-- Keep only signed routing metadata alongside the existing durable receipt.
ALTER TABLE public.whop_event_receipts ADD COLUMN safety_scope text, ADD COLUMN safety_account text;
CREATE FUNCTION public.claim_worker_safety_event(_id text,_type text,_timestamp timestamptz,_hash text,_scope text,_account text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF NOT public.claim_whop_event(_id,_type,_timestamp,_hash) THEN RETURN false; END IF;
 UPDATE public.whop_event_receipts SET safety_scope=_scope,safety_account=_account WHERE event_id=_id;
 RETURN true;
END $$;
REVOKE ALL ON FUNCTION public.claim_worker_safety_event(text,text,timestamptz,text,text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.claim_worker_safety_event(text,text,timestamptz,text,text,text) TO service_role;
