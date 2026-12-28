-- The sign-in provider's admin API inserts the account row first and writes app metadata
-- later in the same transaction, so an insert-time check never saw account_kind and treated
-- an invited employee as a marketplace sign-up. Run the same function at commit and read the
-- committed app metadata; marketplace sign-up rules are unchanged.
DO $bind$
DECLARE def text:=pg_get_functiondef('public.create_account_profile_and_role()'::regprocedure); t record;
 note text:=' -- Only the provider admin API can write app metadata. Never trust user metadata.';
BEGIN
 IF position('NEW.raw_app_meta_data->>''account_kind''=''employee''' in def)=0
 OR position('(NEW.raw_app_meta_data->>''employee_id'')::uuid' in def)=0 OR position(note in def)=0 THEN
 RAISE EXCEPTION 'Expected account trigger is missing; review existing function before changing it';
 END IF;
 def:=replace(def,'NEW.raw_app_meta_data->>','(SELECT u.raw_app_meta_data FROM auth.users u WHERE u.id=NEW.id)->>');
 def:=replace(def,note,note||E'\n -- Runs at commit: app metadata is written after the insert; a row removed meanwhile needs nothing.\n IF NOT EXISTS(SELECT FROM auth.users u WHERE u.id=NEW.id) THEN RETURN NEW; END IF;');
 EXECUTE def;
 FOR t IN SELECT tgname FROM pg_trigger WHERE tgrelid='auth.users'::regclass AND NOT tgisinternal
 AND tgfoid='public.create_account_profile_and_role()'::regprocedure LOOP
 EXECUTE format('DROP TRIGGER %I ON auth.users',t.tgname);
 END LOOP;
 CREATE CONSTRAINT TRIGGER on_auth_user_created_create_profile_and_role AFTER INSERT ON auth.users
 DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION public.create_account_profile_and_role();
END $bind$;