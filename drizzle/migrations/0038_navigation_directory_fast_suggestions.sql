ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS last_seen_at timestamptz;

CREATE TABLE public.suggestions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(user_id) ON DELETE CASCADE,
  body text NOT NULL CHECK (char_length(btrim(body)) BETWEEN 3 AND 2000),
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT ON public.suggestions TO authenticated;
GRANT ALL ON public.suggestions TO service_role;
ALTER TABLE public.suggestions ENABLE ROW LEVEL SECURITY;
CREATE INDEX suggestions_created_idx ON public.suggestions(created_at DESC);
CREATE POLICY "Members submit own suggestions" ON public.suggestions FOR INSERT TO authenticated
  WITH CHECK (user_id = (select auth.uid()) AND EXISTS (SELECT 1 FROM public.user_roles r WHERE r.user_id=(select auth.uid())));
CREATE POLICY "Admins read suggestions" ON public.suggestions FOR SELECT TO authenticated
  USING ((select public.is_admin()));

CREATE FUNCTION public.fast_task_window() RETURNS interval LANGUAGE sql IMMUTABLE SET search_path='' AS $$ SELECT interval '24 hours' $$;

CREATE FUNCTION public.touch_last_seen() RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
  IF (select auth.uid()) IS NULL THEN RETURN; END IF;
  UPDATE public.profiles SET last_seen_at=now()
   WHERE user_id=(select auth.uid()) AND (last_seen_at IS NULL OR last_seen_at < now()-interval '1 minute');
END $$;

CREATE FUNCTION public.open_task_board(_fast boolean DEFAULT false) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE uid uuid := (select auth.uid()); is_worker boolean; ids uuid[] := '{}'; pro boolean; threshold numeric := (public.plan_config()->>'high_value_threshold')::numeric;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Sign in required'; END IF;
  is_worker := EXISTS (SELECT 1 FROM public.user_roles WHERE user_id=uid AND role='worker');
  pro := public.current_plan()='pro';
  IF is_worker THEN PERFORM public.initialize_worker_task_access(); ids := public.current_worker_task_ids(); END IF;
  RETURN coalesce((SELECT jsonb_agg(jsonb_build_object('id',t.id,'title',t.title,'category',t.category,'price',coalesce(t.approved_price,t.price),'deadline',t.deadline,'created_at',t.created_at) ORDER BY t.created_at DESC, t.id)
    FROM public.tasks t
    WHERE t.status='open' AND (t.deadline IS NULL OR t.deadline>now())
      AND (NOT is_worker OR t.client_id<>uid)
      AND (NOT is_worker OR pro OR t.approved_price IS NULL OR t.approved_price<=threshold OR t.id=ANY(ids))
      AND (NOT _fast OR (t.deadline IS NOT NULL AND t.deadline - t.created_at <= public.fast_task_window()))), '[]'::jsonb);
END $$;

CREATE FUNCTION public.worker_directory(_sort text DEFAULT 'rating') RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
BEGIN
  IF (select auth.uid()) IS NULL THEN RAISE EXCEPTION 'Sign in required'; END IF;
  RETURN coalesce((SELECT jsonb_agg(w ORDER BY CASE WHEN _sort='completed' THEN w.completed_count END DESC NULLS LAST, w.rating_avg DESC, w.completed_count DESC, w.name) FROM (
    SELECT p.user_id, p.name, p.rating_avg, p.last_seen_at, p.identity_verification_status='verified' AS verified,
      (SELECT count(*) FROM public.tasks t WHERE t.locked_by=p.user_id AND t.status IN ('approved','resolved'))::int AS completed_count,
      (SELECT count(*) FROM public.ratings r WHERE r.ratee_id=p.user_id)::int AS rating_count
    FROM public.profiles p JOIN public.user_roles ur ON ur.user_id=p.user_id AND ur.role='worker') w), '[]'::jsonb);
END $$;

CREATE FUNCTION public.worker_public_profile(_worker_id uuid) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE result jsonb;
BEGIN
  IF (select auth.uid()) IS NULL THEN RAISE EXCEPTION 'Sign in required'; END IF;
  SELECT jsonb_build_object('user_id',p.user_id,'name',p.name,'rating_avg',p.rating_avg,'last_seen_at',p.last_seen_at,'verified',p.identity_verification_status='verified','joined_at',p.created_at,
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
END $$;

REVOKE EXECUTE ON FUNCTION public.touch_last_seen(), public.open_task_board(boolean), public.worker_directory(text), public.worker_public_profile(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.touch_last_seen(), public.open_task_board(boolean), public.worker_directory(text), public.worker_public_profile(uuid), public.fast_task_window() TO authenticated, service_role;