CREATE TABLE public.admin_emails (email text PRIMARY KEY);
GRANT ALL ON public.admin_emails TO service_role;
ALTER TABLE public.admin_emails ENABLE ROW LEVEL SECURITY;

CREATE FUNCTION public.is_admin() RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO '' AS $$
  SELECT EXISTS (SELECT 1 FROM public.admin_emails a
    WHERE lower(a.email) = lower(COALESCE((SELECT auth.jwt()) ->> 'email', '')));
$$;
REVOKE EXECUTE ON FUNCTION public.is_admin() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.is_admin() TO authenticated, service_role;

CREATE FUNCTION public.admin_overview() RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO '' AS $$
BEGIN
  IF NOT public.is_admin() THEN RAISE EXCEPTION 'Admins only'; END IF;
  RETURN jsonb_build_object(
    'approved_count', (SELECT count(*) FROM public.tasks WHERE status = 'approved'::public.task_status),
    'disputed', COALESCE((SELECT jsonb_agg(jsonb_build_object(
        'id', t.id, 'title', t.title, 'price', t.price, 'dispute_reason', t.dispute_reason,
        'client_name', c.name, 'client_email', c.email, 'worker_name', w.name, 'worker_email', w.email)
        ORDER BY t.created_at DESC)
      FROM public.tasks t JOIN public.profiles c ON c.user_id = t.client_id
      LEFT JOIN public.profiles w ON w.user_id = t.locked_by
      WHERE t.status = 'disputed'::public.task_status), '[]'::jsonb),
    'unverified_workers', COALESCE((SELECT jsonb_agg(jsonb_build_object(
        'user_id', p.user_id, 'name', p.name, 'email', p.email, 'rating_avg', p.rating_avg, 'created_at', p.created_at)
        ORDER BY p.created_at)
      FROM public.profiles p JOIN public.user_roles r ON r.user_id = p.user_id AND r.role = 'worker'::public.app_role
      WHERE p.verification_status <> 'verified'::public.verification_status), '[]'::jsonb)
  );
END; $$;
REVOKE EXECUTE ON FUNCTION public.admin_overview() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.admin_overview() TO authenticated, service_role;

CREATE FUNCTION public.admin_mark_verified(_user_id uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
BEGIN
  IF NOT public.is_admin() THEN RAISE EXCEPTION 'Admins only'; END IF;
  UPDATE public.profiles SET verification_status = 'verified'::public.verification_status WHERE user_id = _user_id;
END; $$;
REVOKE EXECUTE ON FUNCTION public.admin_mark_verified(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.admin_mark_verified(uuid) TO authenticated, service_role;

CREATE FUNCTION public.worker_badges(_worker_ids uuid[])
RETURNS TABLE (user_id uuid, name text, rating_avg numeric, verified boolean)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO '' AS $$
  SELECT p.user_id, p.name, p.rating_avg, p.verification_status = 'verified'::public.verification_status
  FROM public.profiles p
  WHERE p.user_id = ANY(_worker_ids)
    AND (p.user_id = (SELECT auth.uid()) OR EXISTS (
      SELECT 1 FROM public.tasks t WHERE t.locked_by = p.user_id AND t.client_id = (SELECT auth.uid())));
$$;
REVOKE EXECUTE ON FUNCTION public.worker_badges(uuid[]) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.worker_badges(uuid[]) TO authenticated, service_role;

CREATE UNIQUE INDEX IF NOT EXISTS ratings_task_rater_unique ON public.ratings (task_id, rater_id);