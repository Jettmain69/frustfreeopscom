-- Existing links remain intact. No pre-migration evidence grants new work.
ALTER TABLE public.profiles
 ADD COLUMN payout_check_version bigint NOT NULL DEFAULT 0,
 ADD COLUMN payout_check_started_at timestamptz,
 ADD COLUMN payout_account_state text NOT NULL DEFAULT 'unknown'
   CHECK (payout_account_state IN ('unknown','checking','active','restricted','deleted')),
 ADD COLUMN payout_method_status text CHECK (payout_method_status IN ('created','active'));

CREATE FUNCTION public.guard_worker_check() RETURNS trigger LANGUAGE plpgsql SET search_path='' AS $$
BEGIN
 IF TG_OP='UPDATE' AND OLD.payout_account_state='deleted' AND
   (NEW.payout_account_state <> 'deleted' OR NEW.whop_live_account_confirmed OR
    NEW.whop_account_id IS DISTINCT FROM OLD.whop_account_id OR NEW.whop_account_environment IS DISTINCT FROM OLD.whop_account_environment)
 THEN RAISE EXCEPTION 'Deleted account requires separate authorised recovery'; END IF;
 IF current_user NOT IN ('service_role','postgres') AND (
   (TG_OP='INSERT' AND (NEW.payout_check_version<>0 OR NEW.payout_account_state<>'unknown' OR NEW.payout_check_started_at IS NOT NULL OR NEW.payout_method_status IS NOT NULL))
   OR (TG_OP='UPDATE' AND (NEW.payout_check_version,NEW.payout_account_state,NEW.payout_check_started_at,NEW.payout_method_status)
     IS DISTINCT FROM (OLD.payout_check_version,OLD.payout_account_state,OLD.payout_check_started_at,OLD.payout_method_status)))
 THEN RAISE EXCEPTION 'Only the payout check may write provider evidence'; END IF;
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

-- No network I/O inside a transaction. Lock in the same order as set_whop_financial_hold.
CREATE FUNCTION public.worker_payout_check(_worker uuid,_account text,_operation text,_version bigint,_fields jsonb)
RETURNS bigint LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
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
   PERFORM public.set_whop_financial_hold('account:'||_account,_worker,NULL,true,'Whop account deleted');
   RETURN v+1;
 END IF;
 -- Old handlers cleared confirmation and rejected identity on deletion without a tombstone.
 IF p.payout_account_state='deleted' OR
    (p.whop_account_environment='live' AND _account IS NOT NULL AND NOT p.whop_live_account_confirmed
     AND p.whop_verification_status='rejected') THEN RETURN NULL; END IF;
 IF _operation IN ('begin','event') THEN
   IF (p.country,p.state) IS DISTINCT FROM (_fields->>'country',_fields->>'state') THEN RETURN NULL; END IF;
   UPDATE public.profiles SET payout_check_version=v+1,payout_account_state='checking',
     payout_check_started_at=clock_timestamp(),payout_method_status=NULL WHERE user_id=_worker;
   IF _operation='event' THEN
     PERFORM public.set_whop_financial_hold('account:'||_account,_worker,NULL,true,'Awaiting authoritative Whop response');
   END IF;
   RETURN v+1;
 END IF;
 IF _version IS DISTINCT FROM v OR p.payout_account_state<>'checking'
    OR p.payout_check_started_at IS NULL OR p.payout_check_started_at<=clock_timestamp()-interval '10 minutes'
 THEN RETURN NULL; END IF;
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
   payout_account_state=CASE WHEN enabled THEN 'active' ELSE 'restricted' END,
   payout_method_status=_fields->>'method',
   payout_method_saved_at=CASE WHEN _fields->>'method' IS NOT NULL THEN clock_timestamp() END
 WHERE user_id=_worker;
 PERFORM public.set_whop_financial_hold('account:'||_account,_worker,NULL,NOT (enabled AND approved),'Authoritative Whop account eligibility');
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
   AND NOT EXISTS(SELECT FROM public.whop_financial_holds h WHERE h.reference='account:'||p.whop_account_id AND h.active))
$$;
