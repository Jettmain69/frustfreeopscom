CREATE FUNCTION public.protect_owner_profile() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$ BEGIN
IF OLD.user_id=(SELECT user_id FROM public.platform_owner WHERE singleton) THEN
IF TG_OP='DELETE' OR (TG_OP='UPDATE' AND NEW.user_id IS DISTINCT FROM OLD.user_id) THEN RAISE EXCEPTION 'Primary owner account cannot be removed'; END IF;
IF (select auth.uid()) IS NOT NULL AND (select auth.uid()) IS DISTINCT FROM OLD.user_id THEN RAISE EXCEPTION 'Only the primary owner can change their account'; END IF;
END IF;
IF TG_OP='DELETE' THEN RETURN OLD; END IF; RETURN NEW; END $$;
CREATE TRIGGER protect_owner_account BEFORE UPDATE OR DELETE ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.protect_owner_profile();
REVOKE ALL ON FUNCTION public.protect_owner_profile() FROM PUBLIC,anon,authenticated;
DO $$ DECLARE def text; BEGIN SELECT pg_get_functiondef(oid) INTO def FROM pg_proc WHERE pronamespace='public'::regnamespace AND proname='confirm_task_payment_internal'; def:=replace(def,'SELECT * INTO t FROM public.tasks WHERE id=_task_id FOR UPDATE;','IF _actor IS NULL AND (_amount IS NULL OR _amount::text IN (''NaN'',''Infinity'',''-Infinity'') OR _amount<=0 OR _reference IS NULL OR _reference !~ ''^whop:pay_[A-Za-z0-9]+$'') THEN RAISE EXCEPTION ''Valid Whop funding confirmation is required''; END IF;
 SELECT * INTO t FROM public.tasks WHERE id=_task_id FOR UPDATE;'); EXECUTE def; END $$;