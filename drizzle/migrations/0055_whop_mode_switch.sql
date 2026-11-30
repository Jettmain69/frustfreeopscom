CREATE OR REPLACE FUNCTION public.whop_mode() RETURNS text LANGUAGE sql IMMUTABLE SET search_path TO '' AS $$ SELECT 'sandbox'::text $$;
CREATE OR REPLACE FUNCTION public.sync_worker_whop_identity()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO ''
AS $function$
BEGIN
 IF EXISTS(SELECT 1 FROM public.user_roles WHERE user_id=NEW.user_id AND role='worker') THEN
  NEW.identity_verification_status:=CASE WHEN NEW.whop_account_environment=public.whop_mode() AND NEW.whop_account_id IS NOT NULL AND NEW.whop_verification_status='approved' THEN 'verified' ELSE 'unverified' END;
  NEW.verification_status:=CASE WHEN NEW.whop_account_environment=public.whop_mode() AND NEW.whop_account_id IS NOT NULL AND NEW.whop_verification_status='approved' THEN 'verified'::public.verification_status ELSE 'unverified'::public.verification_status END;
 END IF;
 RETURN NEW;
END $function$;
CREATE OR REPLACE FUNCTION public.worker_payout_verified(_user_id uuid)
 RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO ''
AS $function$
 SELECT EXISTS(SELECT 1 FROM public.profiles p JOIN public.user_roles r ON r.user_id=p.user_id WHERE p.user_id=_user_id AND r.role='worker' AND p.whop_account_environment=public.whop_mode() AND p.whop_account_id IS NOT NULL AND p.whop_verification_status='approved' AND p.identity_verification_status='verified');
$function$;