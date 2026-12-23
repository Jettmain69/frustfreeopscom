-- Separate the dormant Worker plan from Client Pro, without changing the existing Client subscription.
ALTER TABLE public.profiles ADD COLUMN worker_plan text NOT NULL DEFAULT 'free';
ALTER TABLE public.profiles ADD CONSTRAINT profiles_worker_plan_check CHECK(worker_plan IN ('free','pro'));
COMMENT ON COLUMN public.profiles.worker_plan IS 'Worker membership, separate from the existing plan column used for Client Pro. Worker Pro offers remain paused.';
-- Preserve any legacy Pro granted to someone originally registered as a Worker; later Client upgrades never change this column.
UPDATE public.profiles p SET worker_plan='pro' WHERE p.plan='pro' AND (SELECT r.role FROM public.user_roles r WHERE r.user_id=p.user_id ORDER BY r.created_at,r.id LIMIT 1)='worker';
CREATE OR REPLACE FUNCTION public.current_plan() RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT coalesce((SELECT CASE WHEN public.active_role(p.user_id)='worker' THEN p.worker_plan ELSE p.plan END FROM public.profiles p WHERE p.user_id=(SELECT auth.uid())),'free');
$$;
CREATE OR REPLACE FUNCTION public.quote_access(_user_id uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT coalesce((SELECT CASE WHEN public.active_role(p.user_id)='worker' THEN p.worker_plan ELSE p.plan END='pro' FROM public.profiles p WHERE p.user_id=_user_id),false);
$$;

-- Deactivated accounts leave public listings, and recurring pause/cancel is honoured in the public Connecting view too.
DO $$ DECLARE def text; BEGIN
 SELECT pg_get_functiondef('public.task_is_public(uuid)'::regprocedure) INTO def;
 IF def IS NOT NULL THEN
  def:=replace(def,'WHERE t.id =', 'WHERE p.deactivated_at IS NULL AND public.recurring_task_discoverable(t.id) AND t.id =');
  EXECUTE def;
 END IF;
 SELECT pg_get_functiondef('public.post_client_hourly_draft(uuid,jsonb,uuid)'::regprocedure) INTO def;
 def:=replace(def,'IF c->>''pricing_type''<>''hourly''', 'IF d.schedule_id IS NOT NULL AND EXISTS(SELECT 1 FROM public.recurring_task_schedules s WHERE s.id=d.schedule_id AND s.status IN (''paused'',''cancelled'')) THEN RAISE EXCEPTION ''Resume the schedule before publishing a posting.''; END IF;
 IF c->>''pricing_type''<>''hourly''');
 EXECUTE def;
END $$;

-- Ended/deactivated accounts cannot be selected as a new Preferred Worker; blocks apply to new invitations too.
DO $$ DECLARE def text; BEGIN
 SELECT pg_get_functiondef('public.set_task_preferred_worker(uuid,uuid,uuid)'::regprocedure) INTO def;
 def:=replace(def,'BEGIN', 'BEGIN
 IF _worker_id IS NOT NULL AND (public.is_blocked_between((SELECT auth.uid()),_worker_id) OR EXISTS(SELECT 1 FROM public.profiles WHERE user_id=_worker_id AND deactivated_at IS NOT NULL)) THEN RAISE EXCEPTION ''This worker is not available for a new project.''; END IF;');
 EXECUTE def;
END $$;
-- Discovery paths use the same rules as profile URLs; staff retain access.
DO $$ DECLARE def text; BEGIN
 SELECT pg_get_functiondef('public.worker_directory(text)'::regprocedure) INTO def;
 def:=replace(def, 'ur.role=''worker'') w', 'ur.role=''worker'' WHERE public.is_admin() OR public.profile_discoverable(p.user_id)) w');
 def:=replace(def, 'AS rating_avg,p.last_seen_at,', 'AS rating_avg,CASE WHEN p.show_online_status OR public.is_admin() THEN p.last_seen_at END AS last_seen_at,');
 EXECUTE def;
 SELECT pg_get_functiondef('public.quote_center()'::regprocedure) INTO def;
 def:=replace(def, '(q.status=''open'' AND NOT coalesce(p.access_revoked,false))', '(q.status=''open'' AND NOT coalesce(p.access_revoked,false) AND p.deactivated_at IS NULL AND NOT public.is_blocked_between(uid,q.client_id))');
 EXECUTE def;
 SELECT pg_get_functiondef('public.worker_task_feed()'::regprocedure) INTO def;
 def:=replace(def, 'WHERE t.status=''open''', 'WHERE t.status=''open'' AND NOT public.is_blocked_between(uid,t.client_id) AND public.recurring_task_discoverable(t.id) AND (t.pricing_type=''hourly'' OR t.paid_at IS NOT NULL) AND (t.preferred_worker_id IS NULL OR t.preferred_worker_id=uid)');
 EXECUTE def;
END $$;
NOTIFY pgrst,'reload schema';
