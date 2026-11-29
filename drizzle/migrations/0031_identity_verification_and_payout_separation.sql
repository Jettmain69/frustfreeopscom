ALTER TABLE public.profiles ADD COLUMN identity_verification_status text NOT NULL DEFAULT 'unverified' CHECK (identity_verification_status IN ('unverified','pending_review','verified'));
CREATE TABLE public.identity_verification_submissions (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL REFERENCES public.profiles(user_id), file_path text NOT NULL UNIQUE,
 note text NOT NULL DEFAULT '' CHECK (length(note)<=1000), status text NOT NULL DEFAULT 'pending_review' CHECK(status IN ('pending_review','verified','rejected')),
 rejection_reason text, submitted_at timestamptz NOT NULL DEFAULT now(), reviewed_at timestamptz, reviewed_by uuid
);
GRANT SELECT ON public.identity_verification_submissions TO authenticated;
GRANT ALL ON public.identity_verification_submissions TO service_role;
ALTER TABLE public.identity_verification_submissions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Owners and staff read identity submissions" ON public.identity_verification_submissions FOR SELECT TO authenticated USING(user_id=(select auth.uid()) OR (select public.is_admin()));
CREATE INDEX identity_submissions_user_date_idx ON public.identity_verification_submissions(user_id,submitted_at DESC);
CREATE INDEX identity_submissions_pending_idx ON public.identity_verification_submissions(submitted_at) WHERE status='pending_review';
CREATE UNIQUE INDEX identity_submissions_one_pending_idx ON public.identity_verification_submissions(user_id) WHERE status='pending_review';
CREATE POLICY "Owners upload identity evidence" ON storage.objects FOR INSERT TO authenticated WITH CHECK(bucket_id='identity-verification' AND (storage.foldername(name))[1]=(select auth.uid())::text AND EXISTS(SELECT 1 FROM public.profiles WHERE user_id=(select auth.uid()) AND identity_verification_status='unverified'));
CREATE POLICY "Owners and staff read private identity evidence" ON storage.objects FOR SELECT TO authenticated USING(bucket_id='identity-verification' AND ((storage.foldername(name))[1]=(select auth.uid())::text OR ((select public.is_admin()) AND EXISTS(SELECT 1 FROM public.identity_verification_submissions s WHERE s.file_path=name))));
CREATE FUNCTION public.submit_identity_verification(_file_path text,_note text DEFAULT '') RETURNS public.identity_verification_submissions LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE uid uuid := (select auth.uid()); p public.profiles; s public.identity_verification_submissions;
BEGIN
 IF uid IS NULL THEN RAISE EXCEPTION 'Sign in to submit verification'; END IF;
 SELECT * INTO p FROM public.profiles WHERE user_id=uid FOR UPDATE;
 IF NOT FOUND OR p.identity_verification_status<>'unverified' THEN RAISE EXCEPTION 'Verification is already pending or complete'; END IF;
 IF length(coalesce(_note,''))>1000 THEN RAISE EXCEPTION 'Keep your note within 1000 characters'; END IF;
 IF split_part(_file_path,'/',1) IS DISTINCT FROM uid::text OR NOT EXISTS(SELECT 1 FROM storage.objects WHERE bucket_id='identity-verification' AND name=_file_path) THEN RAISE EXCEPTION 'Upload your own verification document first'; END IF;
 INSERT INTO public.identity_verification_submissions(user_id,file_path,note) VALUES(uid,_file_path,btrim(coalesce(_note,''))) RETURNING * INTO s;
 UPDATE public.profiles SET identity_verification_status='pending_review' WHERE user_id=uid;
 RETURN s;
END $$;
CREATE FUNCTION public.admin_identity_verification_queue(_page integer DEFAULT 0) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF NOT public.is_admin() THEN RAISE EXCEPTION 'Admin access required'; END IF;
 RETURN jsonb_build_object('total',(SELECT count(*) FROM public.identity_verification_submissions WHERE status='pending_review'),'submissions',coalesce((SELECT jsonb_agg(x ORDER BY x.submitted_at) FROM (SELECT s.*,p.name,p.email,p.country,r.role FROM public.identity_verification_submissions s JOIN public.profiles p ON p.user_id=s.user_id LEFT JOIN public.user_roles r ON r.user_id=s.user_id WHERE s.status='pending_review' ORDER BY s.submitted_at,s.id LIMIT 25 OFFSET greatest(coalesce(_page,0),0)*25) x),'[]'::jsonb));
END $$;
CREATE FUNCTION public.admin_review_identity_verification(_submission_id uuid,_verified boolean,_reason text DEFAULT '') RETURNS public.identity_verification_submissions LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE s public.identity_verification_submissions; uid uuid := (select auth.uid());
BEGIN
 IF uid IS NULL OR NOT public.is_admin() THEN RAISE EXCEPTION 'Admin access required'; END IF;
 IF _verified IS NULL THEN RAISE EXCEPTION 'Choose verified or rejected'; END IF;
 IF NOT _verified AND btrim(coalesce(_reason,''))='' THEN RAISE EXCEPTION 'Add a rejection reason'; END IF;
 IF length(coalesce(_reason,''))>1000 THEN RAISE EXCEPTION 'Keep the reason within 1000 characters'; END IF;
 SELECT * INTO s FROM public.identity_verification_submissions WHERE id=_submission_id FOR UPDATE;
 IF NOT FOUND OR s.status<>'pending_review' THEN RAISE EXCEPTION 'This submission has already been reviewed'; END IF;
 UPDATE public.identity_verification_submissions SET status=CASE WHEN _verified THEN 'verified' ELSE 'rejected' END,rejection_reason=CASE WHEN _verified THEN NULL ELSE btrim(_reason) END,reviewed_by=uid,reviewed_at=now() WHERE id=s.id RETURNING * INTO s;
 UPDATE public.profiles SET identity_verification_status=CASE WHEN _verified THEN 'verified' ELSE 'unverified' END WHERE user_id=s.user_id;
 RETURN s;
END $$;
REVOKE EXECUTE ON FUNCTION public.submit_identity_verification(text,text),public.admin_identity_verification_queue(integer),public.admin_review_identity_verification(uuid,boolean,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.submit_identity_verification(text,text),public.admin_identity_verification_queue(integer),public.admin_review_identity_verification(uuid,boolean,text) TO authenticated,service_role;
CREATE OR REPLACE FUNCTION public.require_client_kyc() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF NOT EXISTS(SELECT 1 FROM public.profiles WHERE user_id=NEW.client_id AND identity_verification_status='verified') THEN RAISE EXCEPTION 'Complete identity verification before posting a task'; END IF;
 RETURN NEW;
END $$;
CREATE OR REPLACE FUNCTION public.premium_worker_matches(_task_id uuid,_worker_id uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT EXISTS(SELECT 1 FROM public.tasks t JOIN public.profiles p ON p.user_id=_worker_id JOIN public.user_roles r ON r.user_id=p.user_id AND r.role='worker' WHERE t.id=_task_id AND t.premium AND p.identity_verification_status='verified' AND p.user_id<>t.client_id AND public.normalized_task_tags(t.tags||ARRAY[t.category]) && public.normalized_task_tags(p.work_categories||p.skills));
$$;
DO $$
DECLARE definition text;
BEGIN
 SELECT pg_get_functiondef('public.start_task_negotiation(uuid)'::regprocedure) INTO definition;
 IF position('worker_stage=''qualified''' in definition)=0 THEN RAISE EXCEPTION 'Unexpected negotiation definition'; END IF;
 definition:=replace(definition,'worker_stage=''qualified''','identity_verification_status=''verified''');
 definition:=replace(definition,'Complete worker qualification before expressing interest','Complete identity verification before expressing interest');
 EXECUTE definition;
 SELECT pg_get_functiondef('public.decide_task_negotiation(uuid,boolean)'::regprocedure) INTO definition;
 IF position('p.whop_account_id IS NOT NULL AND p.whop_verification_status=''approved''' in definition)=0 THEN RAISE EXCEPTION 'Unexpected acceptance definition'; END IF;
 definition:=replace(definition,'p.whop_account_id IS NOT NULL AND p.whop_verification_status=''approved''','p.identity_verification_status=''verified''');
 definition:=replace(definition,'Worker payout verification is required','Worker identity verification is required');
 EXECUTE definition;
 SELECT pg_get_functiondef('public.select_premium_worker(uuid,uuid)'::regprocedure) INTO definition;
 IF position('whop_account_id IS NOT NULL AND whop_verification_status=''approved''' in definition)=0 THEN RAISE EXCEPTION 'Unexpected selection definition'; END IF;
 definition:=replace(definition,'whop_account_id IS NOT NULL AND whop_verification_status=''approved''','identity_verification_status=''verified''');
 definition:=replace(definition,'Worker must complete payout verification before selection','Worker must complete identity verification before selection');
 EXECUTE definition;
 SELECT pg_get_functiondef('public.premium_task_workers(uuid)'::regprocedure) INTO definition;
 EXECUTE replace(definition,'p.verification_status=''verified''','p.identity_verification_status=''verified''');
 SELECT pg_get_functiondef('public.submit_task_for_pricing(text,text,text,numeric,numeric,timestamptz,uuid)'::regprocedure) INTO definition;
 EXECUTE replace(definition,'BEGIN','BEGIN
 IF NOT EXISTS(SELECT 1 FROM public.profiles WHERE user_id=(select auth.uid()) AND identity_verification_status=''verified'') THEN RAISE EXCEPTION ''Complete identity verification before posting a task''; END IF;');
END $$;
CREATE FUNCTION public.payout_reminder_period(_date date) RETURNS date LANGUAGE sql IMMUTABLE SET search_path='' AS $$
 WITH m AS (SELECT date_trunc('month',_date)::date AS first_day,(date_trunc('month',_date)+interval '1 month')::date-date_trunc('month',_date)::date AS days)
 SELECT max(first_day+(days*n/3)) FROM m CROSS JOIN generate_series(0,2) n WHERE first_day+(days*n/3)<=_date;
$$;
REVOKE EXECUTE ON FUNCTION public.payout_reminder_period(date) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.payout_reminder_period(date) TO authenticated,service_role;
CREATE OR REPLACE FUNCTION public.sync_verification_reminder() RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE uid uuid := (select auth.uid()); period date := public.payout_reminder_period((now() AT TIME ZONE 'UTC')::date);
BEGIN
 IF uid IS NULL OR NOT EXISTS(SELECT 1 FROM public.user_roles WHERE user_id=uid AND role='worker') THEN RETURN; END IF;
 IF EXISTS(SELECT 1 FROM public.profiles WHERE user_id=uid AND whop_account_id IS NOT NULL AND whop_verification_status='approved') THEN RETURN; END IF;
 IF EXISTS(SELECT 1 FROM public.verification_reminders WHERE user_id=uid AND public.payout_reminder_period(reminder_date)=period) THEN RETURN; END IF;
 INSERT INTO public.verification_reminders(user_id,reminder_date,body) VALUES(uid,period,'Complete payout verification to stay eligible for your next payout.') ON CONFLICT(user_id,reminder_date) DO NOTHING;
END $$;