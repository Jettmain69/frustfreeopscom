DO $retry$
DECLARE def text:=pg_get_functiondef('public.manage_employee(text,jsonb)'::regprocedure);
BEGIN
 IF position('e.invitation_result=''requesting'' AND e.invitation_attempt_at' in def)=0 THEN
 RAISE EXCEPTION 'Expected invitation guard is missing; review existing function before changing it';
 END IF;
 EXECUTE replace(def,'e.invitation_result=''requesting'' AND e.invitation_attempt_at','e.invitation_result IN (''requesting'',''provisioned'') AND e.invitation_attempt_at');
END $retry$;
CREATE OR REPLACE FUNCTION public.finish_employee_setup() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF NEW.encrypted_password IS DISTINCT FROM OLD.encrypted_password AND length(NEW.encrypted_password)>0 THEN
 UPDATE public.employees SET status='active' WHERE user_id=NEW.id AND status='pending' AND NOT linked
 AND invitation_result='accepted' AND invited_at IS NOT NULL AND email=lower(NEW.email) AND NEW.email_confirmed_at IS NOT NULL
 AND NEW.raw_app_meta_data->>'account_kind'='employee'
 AND NEW.raw_app_meta_data->>'employee_id'=id::text;
 END IF;
 RETURN NEW;
END $$;
NOTIFY pgrst,'reload schema';