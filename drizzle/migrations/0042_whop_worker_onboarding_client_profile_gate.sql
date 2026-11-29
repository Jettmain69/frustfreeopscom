CREATE OR REPLACE FUNCTION public.worker_payout_verified(_user_id uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT EXISTS(SELECT 1 FROM public.profiles p JOIN public.user_roles r ON r.user_id=p.user_id WHERE p.user_id=_user_id AND r.role='worker' AND p.whop_account_id IS NOT NULL AND p.whop_verification_status='approved' AND p.identity_verification_status='verified');
$$;
REVOKE ALL ON FUNCTION public.worker_payout_verified(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.worker_payout_verified(uuid) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.sync_worker_whop_identity() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF EXISTS(SELECT 1 FROM public.user_roles WHERE user_id=NEW.user_id AND role='worker') THEN
  NEW.identity_verification_status:=CASE WHEN NEW.whop_account_id IS NOT NULL AND NEW.whop_verification_status='approved' THEN 'verified' ELSE 'unverified' END;
  NEW.verification_status:=CASE WHEN NEW.whop_account_id IS NOT NULL AND NEW.whop_verification_status='approved' THEN 'verified'::public.verification_status ELSE 'unverified'::public.verification_status END;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER sync_worker_whop_identity BEFORE UPDATE OF whop_account_id,whop_verification_status,identity_verification_status,verification_status ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.sync_worker_whop_identity();
UPDATE public.profiles p SET identity_verification_status=CASE WHEN p.whop_account_id IS NOT NULL AND p.whop_verification_status='approved' THEN 'verified' ELSE 'unverified' END WHERE EXISTS(SELECT 1 FROM public.user_roles r WHERE r.user_id=p.user_id AND r.role='worker');

CREATE OR REPLACE FUNCTION public.require_client_kyc() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF (TG_OP='INSERT' OR NEW.status='pending_price_review') AND NOT EXISTS(SELECT 1 FROM public.profiles WHERE user_id=NEW.client_id AND length(btrim(coalesce(business_name,''))) BETWEEN 2 AND 120 AND length(btrim(coalesce(typical_needs,''))) BETWEEN 3 AND 1000) THEN RAISE EXCEPTION 'Complete profile setup before posting a task'; END IF;
 RETURN NEW;
END $$;
CREATE OR REPLACE FUNCTION public.save_client_profile(_business_name text,_typical_needs text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE uid uuid := (select auth.uid());
BEGIN
 IF uid IS NULL OR NOT EXISTS(SELECT 1 FROM public.user_roles WHERE user_id=uid AND role='client') THEN RAISE EXCEPTION 'Clients only'; END IF;
 IF char_length(btrim(coalesce(_business_name,''))) NOT BETWEEN 2 AND 120 THEN RAISE EXCEPTION 'Business name must be 2-120 characters'; END IF;
 IF char_length(btrim(coalesce(_typical_needs,''))) NOT BETWEEN 3 AND 1000 THEN RAISE EXCEPTION 'Describe what you usually need (3-1000 characters)'; END IF;
 UPDATE public.profiles SET business_name=btrim(_business_name),typical_needs=btrim(_typical_needs) WHERE user_id=uid;
END $$;

-- Preserve the existing payment, pricing, negotiation and plan logic; replace only eligibility checks.
DO $$
DECLARE f record; definition text;
BEGIN
 FOR f IN SELECT oid,proname FROM pg_proc WHERE pronamespace='public'::regnamespace AND proname IN ('submit_task_for_pricing','initialize_worker_task_access','start_task_negotiation','decide_task_negotiation','select_rated_worker','browse_rated_workers','premium_worker_matches','worker_directory','worker_public_profile','worker_badges') LOOP
  definition:=pg_get_functiondef(f.oid);
  IF f.proname='submit_task_for_pricing' THEN
   definition:=replace(definition,'IF NOT EXISTS(SELECT 1 FROM public.profiles WHERE user_id=(select auth.uid()) AND identity_verification_status=''verified'') THEN RAISE EXCEPTION ''Complete identity verification before posting a task''; END IF;','IF NOT EXISTS(SELECT 1 FROM public.profiles WHERE user_id=(select auth.uid()) AND length(btrim(coalesce(business_name,''''))) BETWEEN 2 AND 120 AND length(btrim(coalesce(typical_needs,''''))) BETWEEN 3 AND 1000) THEN RAISE EXCEPTION ''Complete profile setup before posting a task''; END IF;');
  ELSIF f.proname='initialize_worker_task_access' THEN
   definition:=replace(definition,'IF EXISTS(SELECT 1 FROM public.worker_monthly_task_access','IF NOT public.worker_payout_verified(uid) THEN RAISE EXCEPTION ''Complete automated payout verification to start taking tasks.''; END IF;'||chr(10)||' IF EXISTS(SELECT 1 FROM public.worker_monthly_task_access');
  ELSIF f.proname='start_task_negotiation' THEN
   definition:=replace(definition,'NOT EXISTS(SELECT 1 FROM public.profiles WHERE user_id=uid AND identity_verification_status=''verified'')','NOT public.worker_payout_verified(uid)');
   definition:=replace(definition,'Complete identity verification before expressing interest','Complete automated payout verification to start taking tasks.');
  ELSE
   definition:=replace(definition,'p.identity_verification_status=''verified''','public.worker_payout_verified(p.user_id)');
  END IF;
  EXECUTE definition;
 END LOOP;
END $$;

ALTER POLICY "Clients and workers can view eligible tasks" ON public.tasks USING (
 (client_id=(select auth.uid()) AND EXISTS(SELECT 1 FROM public.user_roles r WHERE r.user_id=(select auth.uid()) AND r.role='client')) OR
 (EXISTS(SELECT 1 FROM public.user_roles r WHERE r.user_id=(select auth.uid()) AND r.role='worker') AND
 (locked_by=(select auth.uid()) OR ((select public.worker_payout_verified((select auth.uid()))) AND status='open' AND (approved_price IS NULL OR approved_price<=(select (public.plan_config()->>'high_value_threshold')::numeric) OR (select public.current_plan())='pro' OR id=ANY((select public.current_worker_task_ids())::uuid[])))))
);

CREATE OR REPLACE FUNCTION public.submit_identity_verification(_file_path text,_note text DEFAULT '') RETURNS public.identity_verification_submissions LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$ BEGIN RAISE EXCEPTION 'Manual identity verification is retired. Workers must complete Whop payout onboarding.'; END $$;
CREATE OR REPLACE FUNCTION public.admin_review_identity_verification(_submission_id uuid,_verified boolean,_reason text DEFAULT '') RETURNS public.identity_verification_submissions LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$ BEGIN RAISE EXCEPTION 'Manual identity review is retired; Whop determines worker verification.'; END $$;
CREATE OR REPLACE FUNCTION public.admin_mark_verified(_user_id uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$ BEGIN RAISE EXCEPTION 'Manual verification is retired; Whop determines worker verification.'; END $$;
COMMENT ON TABLE public.identity_verification_submissions IS 'DEPRECATED: manual identity verification retired; retained as private historical evidence. Worker eligibility comes from Whop payout approval.';
