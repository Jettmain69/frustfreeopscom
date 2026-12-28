-- Support tickets in the message inbox may belong to employees before activation.
-- Only the existing security-definer conversation functions can read this lookup.
CREATE OR REPLACE VIEW public.support_identities AS
 SELECT user_id,name,email FROM public.profiles
 UNION ALL SELECT e.user_id,e.full_name,e.email FROM public.employees e
 WHERE NOT e.linked AND e.status='active' AND e.user_id IS NOT NULL
 AND NOT EXISTS(SELECT FROM public.profiles p WHERE p.user_id=e.user_id);
REVOKE ALL ON public.support_identities FROM PUBLIC,anon,authenticated;
ALTER TABLE public.direct_messages DROP CONSTRAINT IF EXISTS direct_messages_member_id_fkey;
ALTER TABLE public.direct_messages ADD CONSTRAINT direct_messages_member_id_fkey FOREIGN KEY(member_id) REFERENCES auth.users(id) NOT VALID;
DO $support$
DECLARE f record;
BEGIN
 FOR f IN SELECT oid FROM pg_proc WHERE pronamespace='public'::regnamespace
 AND proname IN ('direct_thread','admin_direct_threads','send_direct_message') LOOP
 EXECUTE replace(pg_get_functiondef(f.oid),'public.profiles','public.support_identities');
 END LOOP;
END $support$;
NOTIFY pgrst,'reload schema';
