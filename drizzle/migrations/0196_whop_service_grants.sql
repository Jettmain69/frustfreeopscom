-- Supabase's default privileges grant EXECUTE on every new public function to anon and authenticated directly,
-- so 0173's REVOKE ... FROM PUBLIC left these five service-only functions callable by any visitor.
REVOKE ALL ON FUNCTION public.claim_whop_event(text,text,timestamptz,text) FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.finish_whop_event(text,boolean) FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.claim_whop_payment(text,text,uuid) FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.financial_record_is_live(text,uuid) FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.require_live_money() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.claim_whop_event(text,text,timestamptz,text) TO service_role;
GRANT EXECUTE ON FUNCTION public.finish_whop_event(text,boolean) TO service_role;
GRANT EXECUTE ON FUNCTION public.claim_whop_payment(text,text,uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.financial_record_is_live(text,uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.require_live_money() TO service_role;
-- Root cause: from now on a function reaches the browser only through an explicit GRANT.
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE EXECUTE ON FUNCTIONS FROM anon,authenticated;
DO $$ DECLARE f regprocedure; BEGIN
 FOREACH f IN ARRAY ARRAY['public.claim_whop_event(text,text,timestamptz,text)','public.finish_whop_event(text,boolean)','public.claim_whop_payment(text,text,uuid)','public.financial_record_is_live(text,uuid)','public.require_live_money()']::regprocedure[] LOOP
  IF has_function_privilege('anon',f,'EXECUTE') OR has_function_privilege('authenticated',f,'EXECUTE') OR NOT has_function_privilege('service_role',f,'EXECUTE') THEN RAISE EXCEPTION 'Unexpected access on %',f; END IF;
 END LOOP;
END $$;