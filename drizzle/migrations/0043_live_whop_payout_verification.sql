ALTER TABLE public.profiles ADD COLUMN whop_account_environment text NOT NULL DEFAULT 'sandbox' CHECK (whop_account_environment IN ('sandbox','live')), ADD COLUMN whop_sandbox_account_id text;
UPDATE public.profiles SET whop_sandbox_account_id=whop_account_id WHERE whop_account_id IS NOT NULL;
CREATE OR REPLACE FUNCTION public.worker_payout_verified(_user_id uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT EXISTS(SELECT 1 FROM public.profiles p JOIN public.user_roles r ON r.user_id=p.user_id WHERE p.user_id=_user_id AND r.role='worker' AND p.whop_account_environment='live' AND p.whop_account_id IS NOT NULL AND p.whop_verification_status='approved' AND p.identity_verification_status='verified');
$$;
CREATE OR REPLACE FUNCTION public.sync_worker_whop_identity() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF EXISTS(SELECT 1 FROM public.user_roles WHERE user_id=NEW.user_id AND role='worker') THEN
  NEW.identity_verification_status:=CASE WHEN NEW.whop_account_environment='live' AND NEW.whop_account_id IS NOT NULL AND NEW.whop_verification_status='approved' THEN 'verified' ELSE 'unverified' END;
  NEW.verification_status:=CASE WHEN NEW.whop_account_environment='live' AND NEW.whop_account_id IS NOT NULL AND NEW.whop_verification_status='approved' THEN 'verified'::public.verification_status ELSE 'unverified'::public.verification_status END;
 END IF;
 RETURN NEW;
END $$;
UPDATE public.profiles p SET identity_verification_status='unverified' WHERE EXISTS(SELECT 1 FROM public.user_roles r WHERE r.user_id=p.user_id AND r.role='worker') AND p.whop_account_environment='sandbox';
COMMENT ON COLUMN public.profiles.whop_sandbox_account_id IS 'Historical sandbox account reference; never used for live verification or payouts.';
