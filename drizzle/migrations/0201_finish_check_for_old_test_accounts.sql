-- A worker linked only to an old test account has nothing live to check. Close that check instead of
-- leaving it 'checking', so live payout setup can start straight away.
CREATE OR REPLACE FUNCTION public.worker_payout_check(_worker uuid, _account text, _operation text, _version bigint, _fields jsonb)
 RETURNS bigint
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
     IF p.payout_account_state='unknown' AND p.payout_check_started_at>clock_timestamp()-interval '1 minute' AND p.whop_account_id IS NOT NULL AND p.whop_account_environment='live' THEN RETURN -v; END IF;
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
 IF _operation='empty' AND (_account IS NULL OR p.whop_account_environment<>'live') THEN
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
END $function$;
