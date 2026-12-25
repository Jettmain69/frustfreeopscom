-- A hosted remix can restore public functions without their auth-schema triggers.
-- Preserve an existing binding under any name and never run signup twice.
DO $migration$
BEGIN
 IF NOT EXISTS (
   SELECT FROM pg_trigger
   WHERE tgrelid='auth.users'::regclass AND NOT tgisinternal
     AND tgfoid='public.create_account_profile_and_role()'::regprocedure
     AND (tgtype::integer & 4)=4 AND tgenabled IN ('O','A')
 ) THEN
   CREATE TRIGGER on_auth_user_created_create_profile_and_role
   AFTER INSERT ON auth.users FOR EACH ROW EXECUTE FUNCTION public.create_account_profile_and_role();
 END IF;
END $migration$;
