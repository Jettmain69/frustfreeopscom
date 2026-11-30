ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS bio text, ADD COLUMN IF NOT EXISTS portfolio_url text, ADD COLUMN IF NOT EXISTS years_experience integer;

CREATE OR REPLACE FUNCTION public.is_drive_link(_url text) RETURNS boolean LANGUAGE sql IMMUTABLE SET search_path TO '' AS $$
  SELECT coalesce(_url ~* '^https://(drive|docs)\.google\.com/', false) $$;

CREATE OR REPLACE FUNCTION public.save_professional_profile(_bio text, _portfolio_url text, _years integer) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE uid uuid := (select auth.uid()); b text := NULLIF(btrim(coalesce(_bio,'')),''); u text := NULLIF(btrim(coalesce(_portfolio_url,'')),'');
BEGIN
  IF uid IS NULL OR NOT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id=uid AND role='worker') THEN RAISE EXCEPTION 'Workers only'; END IF;
  IF b IS NOT NULL AND length(b) > 500 THEN RAISE EXCEPTION 'Bio must be 500 characters or fewer'; END IF;
  IF u IS NOT NULL AND (u !~* '^https?://' OR length(u) > 500) THEN RAISE EXCEPTION 'Enter a valid link'; END IF;
  IF _years IS NOT NULL AND (_years < 0 OR _years > 60) THEN RAISE EXCEPTION 'Years of experience must be between 0 and 60'; END IF;
  UPDATE public.profiles SET bio=b, portfolio_url=u, years_experience=_years WHERE user_id=uid;
END $$;
REVOKE EXECUTE ON FUNCTION public.save_professional_profile(text,text,integer) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.save_professional_profile(text,text,integer) TO authenticated;

CREATE OR REPLACE FUNCTION public.submit_task_work(_task_id uuid, _deliverable_text text, _deliverable_url text, _deliverable_file_path text DEFAULT NULL::text)
 RETURNS submissions LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $function$
DECLARE
  current_user_id uuid := (SELECT auth.uid());
  new_submission public.submissions;
  clean_text text := NULLIF(BTRIM(COALESCE(_deliverable_text, '')), '');
  clean_url text := NULLIF(BTRIM(COALESCE(_deliverable_url, '')), '');
  clean_file text := NULLIF(BTRIM(COALESCE(_deliverable_file_path, '')), '');
BEGIN
  IF NOT public.is_drive_link(clean_url) THEN RAISE EXCEPTION 'Add a Google Drive link to your work'; END IF;
  IF clean_file IS NOT NULL AND split_part(clean_file, '/', 1) <> _task_id::text THEN RAISE EXCEPTION 'Invalid file'; END IF;
  UPDATE public.tasks SET status = 'submitted'::public.task_status, revision_note = NULL
  WHERE id = _task_id AND status = 'locked'::public.task_status
    AND locked_by = current_user_id AND (lock_expires_at IS NULL OR lock_expires_at >= now());
  IF NOT FOUND THEN RAISE EXCEPTION 'This task is not locked to you or the lock has expired'; END IF;
  INSERT INTO public.submissions (task_id, worker_id, deliverable_text, deliverable_url, deliverable_file_path)
  VALUES (_task_id, current_user_id, clean_text, clean_url, clean_file) RETURNING * INTO new_submission;
  RETURN new_submission;
END; $function$;

CREATE TABLE public.dispute_evidence_links (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  task_id uuid NOT NULL REFERENCES public.tasks(id),
  user_id uuid NOT NULL,
  party text NOT NULL,
  url text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.dispute_evidence_links TO authenticated;
GRANT ALL ON public.dispute_evidence_links TO service_role;
ALTER TABLE public.dispute_evidence_links ENABLE ROW LEVEL SECURITY;
CREATE INDEX dispute_evidence_links_task_idx ON public.dispute_evidence_links (task_id, created_at);
CREATE POLICY "Participants and admins read dispute evidence" ON public.dispute_evidence_links FOR SELECT TO authenticated
USING ((select public.is_admin()) OR task_id IN (SELECT t.id FROM public.tasks t WHERE t.client_id=(select auth.uid()) OR t.locked_by=(select auth.uid())));

CREATE OR REPLACE FUNCTION public.add_dispute_evidence(_task_id uuid, _url text) RETURNS public.dispute_evidence_links
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE uid uuid := (select auth.uid()); t public.tasks; u text := btrim(coalesce(_url,'')); r public.dispute_evidence_links;
BEGIN
  IF NOT public.is_drive_link(u) OR length(u) > 500 THEN RAISE EXCEPTION 'Enter a Google Drive link'; END IF;
  SELECT * INTO t FROM public.tasks WHERE id=_task_id;
  IF NOT FOUND OR t.status <> 'disputed' OR uid IS NULL OR (uid <> t.client_id AND uid IS DISTINCT FROM t.locked_by) THEN RAISE EXCEPTION 'Evidence can only be added to your disputed tasks'; END IF;
  IF (SELECT count(*) FROM public.dispute_evidence_links WHERE task_id=_task_id AND user_id=uid) >= 10 THEN RAISE EXCEPTION 'Evidence limit reached'; END IF;
  INSERT INTO public.dispute_evidence_links (task_id,user_id,party,url) VALUES (_task_id, uid, CASE WHEN uid=t.client_id THEN 'client' ELSE 'worker' END, u) RETURNING * INTO r;
  RETURN r;
END $$;
REVOKE EXECUTE ON FUNCTION public.add_dispute_evidence(uuid,text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.add_dispute_evidence(uuid,text) TO authenticated;

CREATE SEQUENCE public.report_number_seq;
CREATE TABLE public.reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  report_code text NOT NULL UNIQUE DEFAULT ('RPT-' || lpad(nextval('public.report_number_seq')::text, 6, '0')),
  reporter_id uuid NOT NULL DEFAULT auth.uid(),
  reported_user_id uuid NOT NULL REFERENCES public.profiles(user_id),
  task_id uuid REFERENCES public.tasks(id),
  reason text NOT NULL,
  description text NOT NULL,
  status text NOT NULL DEFAULT 'open',
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT reports_reason_check CHECK (reason IN ('harassment','fraud_or_scam','off_platform_contact','poor_conduct','spam','other')),
  CONSTRAINT reports_status_check CHECK (status IN ('open','reviewing','closed')),
  CONSTRAINT reports_description_len CHECK (length(btrim(description)) BETWEEN 10 AND 2000),
  CONSTRAINT reports_not_self CHECK (reporter_id <> reported_user_id)
);
GRANT INSERT, SELECT, UPDATE ON public.reports TO authenticated;
GRANT USAGE ON SEQUENCE public.report_number_seq TO authenticated;
GRANT ALL ON public.reports TO service_role;
ALTER TABLE public.reports ENABLE ROW LEVEL SECURITY;
CREATE INDEX reports_created_idx ON public.reports (created_at DESC);
CREATE INDEX reports_reporter_idx ON public.reports (reporter_id);
CREATE INDEX reports_reported_idx ON public.reports (reported_user_id);
CREATE INDEX reports_task_idx ON public.reports (task_id);
CREATE POLICY "Users file reports" ON public.reports FOR INSERT TO authenticated WITH CHECK (reporter_id=(select auth.uid()) AND status='open');
CREATE POLICY "Admins read reports" ON public.reports FOR SELECT TO authenticated USING ((select public.is_admin()));
CREATE POLICY "Admins update reports" ON public.reports FOR UPDATE TO authenticated USING ((select public.is_admin())) WITH CHECK ((select public.is_admin()));

CREATE OR REPLACE FUNCTION public.admin_report_list() RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO '' AS $$
BEGIN
  IF NOT public.is_admin() THEN RAISE EXCEPTION 'Admins only'; END IF;
  RETURN coalesce((SELECT jsonb_agg(jsonb_build_object('id',r.id,'report_code',r.report_code,'reason',r.reason,'description',r.description,'status',r.status,'created_at',r.created_at,'task_id',r.task_id,'task_title',t.title,
    'reporter_name',a.name,'reporter_email',a.email,'reported_name',b.name,'reported_email',b.email,'reported_user_id',r.reported_user_id) ORDER BY r.created_at DESC)
    FROM public.reports r LEFT JOIN public.profiles a ON a.user_id=r.reporter_id LEFT JOIN public.profiles b ON b.user_id=r.reported_user_id LEFT JOIN public.tasks t ON t.id=r.task_id), '[]'::jsonb);
END $$;
REVOKE EXECUTE ON FUNCTION public.admin_report_list() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.admin_report_list() TO authenticated;

CREATE OR REPLACE FUNCTION public.worker_directory(_sort text DEFAULT 'rating'::text) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO '' AS $function$
BEGIN
  IF (select auth.uid()) IS NULL THEN RAISE EXCEPTION 'Sign in required'; END IF;
  RETURN coalesce((SELECT jsonb_agg(w ORDER BY CASE WHEN _sort='completed' THEN w.completed_count END DESC NULLS LAST, w.rating_avg DESC, w.completed_count DESC, w.name) FROM (
    SELECT p.user_id, p.name, p.rating_avg, p.last_seen_at, public.worker_payout_verified(p.user_id) AS verified,
      p.work_categories, p.skills, p.bio, p.portfolio_url, p.years_experience,
      (SELECT count(*) FROM public.tasks t WHERE t.locked_by=p.user_id AND t.status IN ('approved','resolved'))::int AS completed_count,
      (SELECT count(*) FROM public.ratings r WHERE r.ratee_id=p.user_id)::int AS rating_count
    FROM public.profiles p JOIN public.user_roles ur ON ur.user_id=p.user_id AND ur.role='worker') w), '[]'::jsonb);
END $function$;

CREATE OR REPLACE FUNCTION public.worker_public_profile(_worker_id uuid) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO '' AS $function$
DECLARE result jsonb;
BEGIN
  IF (select auth.uid()) IS NULL THEN RAISE EXCEPTION 'Sign in required'; END IF;
  SELECT jsonb_build_object('user_id',p.user_id,'name',p.name,'rating_avg',p.rating_avg,'last_seen_at',p.last_seen_at,'verified',public.worker_payout_verified(p.user_id),'joined_at',p.created_at,
    'bio',p.bio,'portfolio_url',p.portfolio_url,'years_experience',p.years_experience,'work_categories',p.work_categories,'skills',p.skills,
    'history',coalesce((SELECT jsonb_agg(h ORDER BY h.started_at DESC) FROM (
       SELECT t.id, t.title, t.category, coalesce(t.approved_price,t.price) AS price,
         CASE WHEN t.locked_by=p.user_id THEN t.status::text ELSE 'released' END AS status,
         min(ta.locked_at) AS started_at,
         (SELECT r.score FROM public.ratings r WHERE r.task_id=t.id AND r.ratee_id=p.user_id ORDER BY r.created_at DESC LIMIT 1) AS score,
         (SELECT r.comment FROM public.ratings r WHERE r.task_id=t.id AND r.ratee_id=p.user_id ORDER BY r.created_at DESC LIMIT 1) AS comment
       FROM public.task_assignments ta JOIN public.tasks t ON t.id=ta.task_id
       WHERE ta.worker_id=p.user_id GROUP BY t.id) h),'[]'::jsonb))
  INTO result FROM public.profiles p JOIN public.user_roles ur ON ur.user_id=p.user_id AND ur.role='worker' WHERE p.user_id=_worker_id;
  IF result IS NULL THEN RAISE EXCEPTION 'Worker not found'; END IF;
  RETURN result;
END $function$;

CREATE OR REPLACE FUNCTION public.open_task_board(_fast boolean DEFAULT false) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $function$
DECLARE uid uuid := (select auth.uid()); is_worker boolean; ids uuid[] := '{}'; pro boolean; threshold numeric := (public.plan_config()->>'high_value_threshold')::numeric;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Sign in required'; END IF;
  is_worker := EXISTS (SELECT 1 FROM public.user_roles WHERE user_id=uid AND role='worker');
  pro := public.current_plan()='pro';
  IF is_worker THEN PERFORM public.initialize_worker_task_access(); ids := public.current_worker_task_ids(); END IF;
  RETURN coalesce((SELECT jsonb_agg(jsonb_build_object('id',t.id,'title',t.title,'category',t.category,'tags',t.tags,'price',coalesce(t.approved_price,t.price),'deadline',t.deadline,'created_at',t.created_at) ORDER BY t.created_at DESC, t.id)
    FROM public.tasks t
    WHERE t.status='open' AND (t.deadline IS NULL OR t.deadline>now())
      AND (NOT is_worker OR t.client_id<>uid)
      AND (NOT is_worker OR pro OR t.approved_price IS NULL OR t.approved_price<=threshold OR t.id=ANY(ids))
      AND (NOT _fast OR (t.deadline IS NOT NULL AND t.deadline - t.created_at <= public.fast_task_window()))), '[]'::jsonb);
END $function$;

DROP FUNCTION IF EXISTS public.browse_rated_workers(integer);
CREATE FUNCTION public.browse_rated_workers(_page integer DEFAULT 0, _min_rating numeric DEFAULT 4.2) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO '' AS $function$
DECLARE m numeric := greatest(coalesce(_min_rating,0),0);
BEGIN
 IF (select auth.uid()) IS NULL OR public.current_plan()<>'pro' OR NOT EXISTS(SELECT 1 FROM public.user_roles WHERE user_id=(select auth.uid()) AND role='client') THEN RAISE EXCEPTION 'Pro clients only'; END IF;
 RETURN jsonb_build_object('total',(SELECT count(*) FROM public.profiles p JOIN public.user_roles r ON r.user_id=p.user_id WHERE r.role='worker' AND public.worker_payout_verified(p.user_id) AND p.user_id<>(select auth.uid()) AND p.rating_avg>=m),
 'workers',coalesce((SELECT jsonb_agg(w ORDER BY w.rating_avg DESC,w.name,w.user_id) FROM (SELECT p.user_id,p.name,p.rating_avg,public.worker_payout_verified(p.user_id) AS verified,p.work_categories,p.skills,p.bio,p.years_experience FROM public.profiles p JOIN public.user_roles r ON r.user_id=p.user_id WHERE r.role='worker' AND public.worker_payout_verified(p.user_id) AND p.user_id<>(select auth.uid()) AND p.rating_avg>=m ORDER BY p.rating_avg DESC,p.name,p.user_id LIMIT 25 OFFSET greatest(coalesce(_page,0),0)*25) w),'[]'::jsonb));
END $function$;
REVOKE EXECUTE ON FUNCTION public.browse_rated_workers(integer,numeric) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.browse_rated_workers(integer,numeric) TO authenticated;