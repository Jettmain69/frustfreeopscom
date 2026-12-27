-- Correct direct role grants left by database default privileges.
-- Keep the client-facing live_money_enabled() status check unchanged.
DO $grants$
DECLARE
  target regprocedure;
BEGIN
  FOREACH target IN ARRAY ARRAY[
    'public.claim_whop_event(text,text,timestamptz,text)'::regprocedure,
    'public.finish_whop_event(text,boolean)'::regprocedure,
    'public.claim_whop_payment(text,text,uuid)'::regprocedure,
    'public.financial_record_is_live(text,uuid)'::regprocedure,
    'public.require_live_money()'::regprocedure
  ] LOOP
    EXECUTE format('REVOKE EXECUTE ON FUNCTION %s FROM PUBLIC, anon, authenticated', target);
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role', target);
    IF has_function_privilege('anon', target, 'EXECUTE')
       OR has_function_privilege('authenticated', target, 'EXECUTE')
       OR NOT has_function_privilege('service_role', target, 'EXECUTE') THEN
      RAISE EXCEPTION 'Unexpected effective grants on %', target;
    END IF;
  END LOOP;
END
$grants$;
