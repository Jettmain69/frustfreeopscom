-- Hosted copies can lose role-level settings even when functions are present.
-- Reapply the same request hook used by 0156, preserving anonymous access per 0161.
DO $migration$
BEGIN
 IF EXISTS (SELECT FROM pg_roles WHERE rolname='authenticator' AND
   EXISTS (SELECT FROM unnest(rolconfig) c WHERE c LIKE 'pgrst.db_pre_request=%'
     AND c <> 'pgrst.db_pre_request=public.check_request_access')) THEN
   RAISE EXCEPTION 'Review existing API pre-request hook before enabling employee access';
 END IF;
 ALTER ROLE authenticator SET pgrst.db_pre_request='public.check_request_access';
END $migration$;
GRANT EXECUTE ON FUNCTION public.check_request_access() TO anon,authenticated;
NOTIFY pgrst,'reload config';

-- The hourly review queue loops through team roles and writes worker alerts.
-- Suppress marketplace notifications for employee identities, even after revocation.
CREATE OR REPLACE FUNCTION public.skip_employee_alert() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF EXISTS(SELECT FROM public.employees WHERE user_id=NEW.worker_id AND NOT linked) THEN RETURN NULL; END IF;
 RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS skip_employee_alert ON public.worker_notifications;
CREATE TRIGGER skip_employee_alert BEFORE INSERT ON public.worker_notifications
 FOR EACH ROW EXECUTE FUNCTION public.skip_employee_alert();
