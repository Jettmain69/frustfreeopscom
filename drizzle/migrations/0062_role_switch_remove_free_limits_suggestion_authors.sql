-- 1. Dual roles with a remembered active role
ALTER TABLE public.profiles ADD COLUMN active_role public.app_role;
COMMENT ON COLUMN public.profiles.active_role IS 'Role the account is currently using; NULL means its only role. Set only by switch_active_role/admin_set_user_role.';
ALTER TABLE public.user_roles DROP CONSTRAINT user_roles_user_id_key;
ALTER TABLE public.user_roles ADD CONSTRAINT user_roles_user_id_role_key UNIQUE (user_id, role);

CREATE FUNCTION public.active_role(_user_id uuid) RETURNS public.app_role
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO '' AS $fn$
 SELECT coalesce(
  (SELECT r.role FROM public.profiles p JOIN public.user_roles r ON r.user_id=p.user_id AND r.role=p.active_role WHERE p.user_id=_user_id),
  (SELECT r.role FROM public.user_roles r WHERE r.user_id=_user_id ORDER BY r.created_at, r.id LIMIT 1));
$fn$;
REVOKE EXECUTE ON FUNCTION public.active_role(uuid) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.active_role(uuid) TO service_role;

CREATE FUNCTION public.switch_active_role(_role public.app_role) RETURNS public.app_role
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $fn$
DECLARE uid uuid := (select auth.uid());
BEGIN
 IF uid IS NULL THEN RAISE EXCEPTION 'Sign in required'; END IF;
 IF _role IS NULL THEN RAISE EXCEPTION 'Choose Client or Worker'; END IF;
 PERFORM 1 FROM public.profiles WHERE user_id=uid FOR UPDATE;
 IF NOT FOUND OR NOT EXISTS(SELECT 1 FROM public.user_roles WHERE user_id=uid) THEN RAISE EXCEPTION 'Account setup is incomplete'; END IF;
 INSERT INTO public.user_roles(user_id, role) VALUES(uid, _role) ON CONFLICT (user_id, role) DO NOTHING;
 UPDATE public.profiles SET active_role=_role WHERE user_id=uid;
 RETURN _role;
END $fn$;
REVOKE EXECUTE ON FUNCTION public.switch_active_role(public.app_role) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.switch_active_role(public.app_role) TO authenticated, service_role;

-- 2. Suggestions with their author, staff only
CREATE FUNCTION public.admin_suggestions() RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO '' AS $fn$
BEGIN
 IF NOT public.is_admin() THEN RAISE EXCEPTION 'Admins only'; END IF;
 RETURN coalesce((SELECT jsonb_agg(x ORDER BY x.created_at DESC) FROM (SELECT s.id, s.body, s.created_at, p.name, p.email FROM public.suggestions s LEFT JOIN public.profiles p ON p.user_id=s.user_id ORDER BY s.created_at DESC LIMIT 500) x), '[]'::jsonb);
END $fn$;
REVOKE EXECUTE ON FUNCTION public.admin_suggestions() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.admin_suggestions() TO authenticated, service_role;

-- 3. Patch existing functions in place (fails loudly if the expected text is missing)
DO $do$
DECLARE
 edits text[][] := ARRAY[
  ARRAY['public.my_track_record()', $s$SELECT role INTO r FROM public.user_roles WHERE user_id=uid LIMIT 1;$s$, $s$r := public.active_role(uid);$s$],
  ARRAY['public.admin_users(text,text,text,text,integer,boolean)', $s$LEFT JOIN public.user_roles r ON r.user_id=u.id$s$, $s$LEFT JOIN public.user_roles r ON r.user_id=u.id AND r.role=public.active_role(u.id)$s$],
  ARRAY['public.admin_identity_verification_queue(integer)', $s$LEFT JOIN public.user_roles r ON r.user_id=s.user_id$s$, $s$LEFT JOIN public.user_roles r ON r.user_id=s.user_id AND r.role=public.active_role(s.user_id)$s$],
  ARRAY['public.admin_set_user_role(uuid,public.app_role)', $s$DELETE FROM public.user_roles WHERE user_id=_user_id AND role<>_role;$s$, $s$DELETE FROM public.user_roles WHERE user_id=_user_id AND role<>_role; UPDATE public.profiles SET active_role=_role WHERE user_id=_user_id;$s$],
  ARRAY['public.submit_task_for_pricing(text,text,text,numeric,numeric,timestamptz,uuid)', $s$IF public.current_plan()='free' AND (public.client_plan_usage()->>'active_count')::integer >= (public.plan_config()->>'client_monthly_limit')::integer THEN RAISE EXCEPTION 'Free plan active-task limit reached. Complete a task or upgrade to Pro.'; END IF;$s$, ''],
  ARRAY['public.submit_task_placement(text,text,text,numeric,numeric,timestamptz,boolean,text[],uuid,boolean)', $s$IF public.current_plan()='free' AND (public.client_plan_usage()->>'active_count')::integer >= (public.plan_config()->>'client_monthly_limit')::integer THEN RAISE EXCEPTION 'Free plan active-task limit reached. Complete a task or upgrade to Pro.'; END IF;$s$, ''],
  ARRAY['public.start_task_negotiation(uuid)', $s$PERFORM public.initialize_worker_task_access();$s$, ''],
  ARRAY['public.start_task_negotiation(uuid)', $s$IF EXISTS(SELECT 1 FROM public.tasks WHERE id=_task_id AND approved_price>(public.plan_config()->>'high_value_threshold')::numeric) AND public.current_plan()<>'pro' AND NOT _task_id=ANY(public.current_worker_task_ids()) THEN RAISE EXCEPTION 'Upgrade to Pro to see all high-value tasks'; END IF;$s$, '']
 ];
 d text; i int;
BEGIN
 FOR i IN 1..array_length(edits,1) LOOP
  d := pg_get_functiondef(edits[i][1]::regprocedure);
  IF position(edits[i][2] in d)=0 THEN RAISE EXCEPTION 'Expected text not found in %', edits[i][1]; END IF;
  EXECUTE replace(d, edits[i][2], edits[i][3]);
 END LOOP;
END $do$;

-- 4. Free plan limits removed
CREATE OR REPLACE FUNCTION public.plan_config() RETURNS jsonb LANGUAGE sql IMMUTABLE SET search_path TO '' AS $fn$ SELECT '{"high_value_threshold":100}'::jsonb $fn$;

CREATE OR REPLACE FUNCTION public.enforce_client_plan_limit() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $fn$
-- Free plan posting limits are retired: every plan can post any number of tasks.
BEGIN RETURN NEW; END $fn$;

CREATE OR REPLACE FUNCTION public.worker_task_feed() RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $fn$
DECLARE uid uuid := (select auth.uid());
BEGIN
 IF uid IS NULL OR NOT EXISTS(SELECT 1 FROM public.user_roles WHERE user_id=uid AND role='worker') THEN RAISE EXCEPTION 'Workers only'; END IF;
 IF NOT public.worker_payout_verified(uid) THEN RAISE EXCEPTION 'Complete automated payout verification to start taking tasks.'; END IF;
 RETURN jsonb_build_object('tasks',coalesce((SELECT jsonb_agg(t ORDER BY t.created_at DESC,t.id) FROM public.tasks t WHERE t.status='open' AND t.client_id<>uid AND (t.deadline IS NULL OR t.deadline>now())),'[]'::jsonb),
 'hidden_high_value_count',0,'config',public.plan_config());
END $fn$;

CREATE OR REPLACE FUNCTION public.open_task_board(_fast boolean DEFAULT false) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $fn$
DECLARE uid uuid := (select auth.uid()); is_worker boolean;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Sign in required'; END IF;
  is_worker := public.active_role(uid)='worker';
  IF is_worker AND NOT public.worker_payout_verified(uid) THEN RAISE EXCEPTION 'Complete automated payout verification to start taking tasks.'; END IF;
  RETURN coalesce((SELECT jsonb_agg(jsonb_build_object('id',t.id,'title',t.title,'category',t.category,'tags',t.tags,'price',coalesce(t.approved_price,t.price),'deadline',t.deadline,'created_at',t.created_at) ORDER BY t.created_at DESC, t.id)
    FROM public.tasks t
    WHERE t.status='open' AND (t.deadline IS NULL OR t.deadline>now())
      AND (NOT is_worker OR t.client_id<>uid)
      AND (NOT _fast OR (t.deadline IS NOT NULL AND t.deadline - t.created_at <= public.fast_task_window()))), '[]'::jsonb);
END $fn$;

COMMENT ON FUNCTION public.initialize_worker_task_access() IS 'DEPRECATED: Free worker monthly high-value allocation is retired.';
COMMENT ON TABLE public.worker_monthly_task_access IS 'DEPRECATED: Free worker monthly high-value allocation is retired.';

DROP POLICY "Clients and workers can view eligible tasks" ON public.tasks;
CREATE POLICY "Clients and workers can view eligible tasks" ON public.tasks FOR SELECT TO authenticated USING (
 (client_id = (select auth.uid()) AND EXISTS (SELECT 1 FROM public.user_roles r WHERE r.user_id = (select auth.uid()) AND r.role = 'client'::public.app_role))
 OR (EXISTS (SELECT 1 FROM public.user_roles r WHERE r.user_id = (select auth.uid()) AND r.role = 'worker'::public.app_role)
     AND (locked_by = (select auth.uid()) OR ((select public.worker_payout_verified((select auth.uid()))) AND status = 'open'::public.task_status)))
);