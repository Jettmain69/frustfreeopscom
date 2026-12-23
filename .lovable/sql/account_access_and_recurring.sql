-- Active session checks on every Data API call, Storage policy, and authenticated Edge Function.
CREATE FUNCTION public.session_is_active() RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
 SELECT EXISTS(SELECT 1 FROM auth.sessions s WHERE s.user_id=(SELECT auth.uid()) AND s.id=nullif((SELECT auth.jwt())->>'session_id','')::uuid AND (s.not_after IS NULL OR s.not_after>now()));
$$;
CREATE FUNCTION public.session_is_assured() RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
 SELECT coalesce((SELECT auth.jwt())->>'aal','aal1')='aal2' OR NOT EXISTS(SELECT 1 FROM auth.mfa_factors f WHERE f.user_id=(SELECT auth.uid()) AND f.status='verified');
$$;
CREATE FUNCTION public.assert_workspace_access() RETURNS void LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
BEGIN
 IF (SELECT auth.uid()) IS NULL OR NOT public.session_is_active() THEN RAISE EXCEPTION 'This session has ended. Sign in again.' USING ERRCODE='28000'; END IF;
 IF NOT public.session_is_assured() THEN RAISE EXCEPTION 'Enter your authenticator code to continue.' USING ERRCODE='28000'; END IF;
 IF EXISTS(SELECT 1 FROM public.profiles WHERE user_id=(SELECT auth.uid()) AND (access_revoked OR deactivated_at IS NOT NULL)) THEN RAISE EXCEPTION 'Your account is not active.' USING ERRCODE='42501'; END IF;
END $$;
CREATE FUNCTION public.check_request_access() RETURNS void LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE path text:=coalesce(current_setting('request.path',true),'');
BEGIN
 IF (SELECT auth.role()) <> 'authenticated' THEN RETURN; END IF;
 IF NOT public.session_is_active() THEN RAISE EXCEPTION 'This session has ended. Sign in again.' USING ERRCODE='28000'; END IF;
 IF NOT public.session_is_assured() THEN RAISE EXCEPTION 'Enter your authenticator code to continue.' USING ERRCODE='28000'; END IF;
 -- Deactivated accounts can hydrate their own account and request reactivation, but cannot use normal workspace RPCs or records.
 IF EXISTS(SELECT 1 FROM public.profiles WHERE user_id=(SELECT auth.uid()) AND deactivated_at IS NOT NULL)
 AND path NOT IN ('/profiles','/user_roles','/rpc/current_team_role','/rpc/account_settings') THEN
  RAISE EXCEPTION 'Your account is deactivated. Reactivate it to continue.' USING ERRCODE='42501';
 END IF;
END $$;
REVOKE ALL ON FUNCTION public.session_is_active(),public.session_is_assured(),public.assert_workspace_access(),public.check_request_access() FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.session_is_active(),public.session_is_assured(),public.assert_workspace_access(),public.check_request_access() TO authenticated,service_role;
ALTER ROLE authenticator SET pgrst.db_pre_request='public.check_request_access';
NOTIFY pgrst,'reload config';

-- Storage is not served by PostgREST, so check the session in a restrictive policy too.
CREATE POLICY "Active assured sessions only" ON storage.objects AS RESTRICTIVE FOR ALL TO authenticated
 USING ((SELECT public.session_is_active()) AND (SELECT public.session_is_assured()) AND NOT EXISTS(SELECT 1 FROM public.profiles p WHERE p.user_id=(SELECT auth.uid()) AND p.deactivated_at IS NOT NULL))
 WITH CHECK ((SELECT public.session_is_active()) AND (SELECT public.session_is_assured()) AND NOT EXISTS(SELECT 1 FROM public.profiles p WHERE p.user_id=(SELECT auth.uid()) AND p.deactivated_at IS NOT NULL));

-- Restrictive policies are an additional guard and leave every existing access policy intact.
DO $$ DECLARE r record; BEGIN
 FOR r IN SELECT DISTINCT tablename FROM pg_policies WHERE schemaname='public' AND roles && ARRAY['authenticated','public']::name[] LOOP
  EXECUTE format('CREATE POLICY "Active assured sessions only" ON public.%I AS RESTRICTIVE FOR ALL TO authenticated USING ((SELECT public.session_is_active()) AND (SELECT public.session_is_assured())) WITH CHECK ((SELECT public.session_is_active()) AND (SELECT public.session_is_assured()))',r.tablename);
 END LOOP;
END $$;

-- Fresh, one-time deletion codes are checked before account obligations are considered. No account is erased.
-- Deactivated accounts cannot use account_settings to edit or withdraw, only read/reactivate/export.
DO $$ DECLARE def text; BEGIN
 SELECT pg_get_functiondef('public.account_settings(text,jsonb)'::regprocedure) INTO def;
 def:=replace(def,'  IF action = ''get'' THEN', '  IF p.deactivated_at IS NOT NULL AND action NOT IN (''get'',''reactivate'',''export'',''record_login'') THEN RAISE EXCEPTION ''Reactivate your account before changing it.''; END IF;
  IF action = ''reactivate'' AND EXISTS(SELECT 1 FROM public.account_deletion_requests WHERE user_id=uid AND status IN (''approved'',''completed'')) THEN RAISE EXCEPTION ''Your account deletion was approved. Contact Customer Support.''; END IF;
  IF action = ''get'' THEN');
 EXECUTE def;
END $$;

-- Individual recurring postings get an authoritative deadline, in the schedule's timezone, rather than reusing the series end.
CREATE OR REPLACE FUNCTION public.start_client_draft_post(_draft_id uuid,_configuration jsonb,_worker_id uuid DEFAULT NULL) RETURNS public.pending_task_posts LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE u uuid:=public.require_client_tools(); d public.client_task_drafts; p public.pending_task_posts; c jsonb:=public.clean_task_configuration(_configuration); s public.recurring_task_schedules; due timestamptz; duration interval;
BEGIN
 SELECT * INTO d FROM public.client_task_drafts WHERE id=_draft_id AND client_id=u FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Draft not found'; END IF;
 IF d.post_id IS NOT NULL THEN SELECT * INTO p FROM public.pending_task_posts WHERE id=d.post_id; RETURN p; END IF;
 IF d.status<>'draft' THEN RAISE EXCEPTION 'Draft already published'; END IF;
 IF c->>'pricing_type'<>'fixed' THEN RAISE EXCEPTION 'Fixed-price draft required'; END IF;
 IF d.schedule_id IS NOT NULL THEN
  SELECT * INTO s FROM public.recurring_task_schedules WHERE id=d.schedule_id;
  IF s.status IN ('cancelled','paused') THEN RAISE EXCEPTION 'Resume the schedule before publishing a posting.'; END IF;
  due:=coalesce(d.deadline_at,public.recurring_occurrence(s.start_local,s.frequency,s.interval_days,d.occurrence_index+1,s.timezone));
  duration:=greatest(due-d.scheduled_at,interval '1 hour');
  IF due < now()+interval '1 hour' THEN due:=now()+duration; END IF;
  c:=c||jsonb_build_object('deadline',due);
 END IF;
 p:=public.start_task_post(c->>'title',c->>'description',c->>'category',(c->>'fixed_price')::numeric,(c->>'deadline')::timestamptz,ARRAY(SELECT jsonb_array_elements_text(c->'tags')),(c->>'urgent')::boolean);
 IF _worker_id IS NOT NULL THEN PERFORM public.set_task_preferred_worker(p.id,NULL,_worker_id); END IF;
 UPDATE public.client_task_drafts SET configuration=c,post_id=p.id,status='reviewing',read_at=now() WHERE id=d.id;
 RETURN p;
END $$;

-- Series pause/cancel only affects discovery, never obligations or a worker's active project.
CREATE FUNCTION public.recurring_task_discoverable(_task uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT NOT EXISTS(SELECT 1 FROM public.client_task_drafts d JOIN public.recurring_task_schedules s ON s.id=d.schedule_id WHERE d.task_id=_task AND s.status IN ('paused','cancelled'));
$$;
REVOKE ALL ON FUNCTION public.recurring_task_discoverable(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.recurring_task_discoverable(uuid) TO authenticated,service_role;
DO $$ DECLARE def text; BEGIN
 SELECT pg_get_functiondef('public.open_task_board(boolean)'::regprocedure) INTO def;
 def:=replace(def,'WHERE t.status=''open'' AND','WHERE t.status=''open'' AND public.recurring_task_discoverable(t.id) AND (t.pricing_type=''hourly'' OR t.paid_at IS NOT NULL) AND (t.preferred_worker_id IS NULL OR t.preferred_worker_id=uid OR t.client_id=uid) AND');
 EXECUTE def;
 SELECT pg_get_functiondef('public.connecting_overview()'::regprocedure) INTO def;
 def:=replace(def,'AND t.client_id<>uid','AND t.client_id<>uid AND NOT public.is_blocked_between(uid,t.client_id) AND public.recurring_task_discoverable(t.id) AND (t.pricing_type=''hourly'' OR t.paid_at IS NOT NULL) AND (t.preferred_worker_id IS NULL OR t.preferred_worker_id=uid)');
 def:=replace(def,'AND NOT p.access_revoked GROUP BY 1','AND NOT p.access_revoked AND p.deactivated_at IS NULL AND p.profile_visibility=''public'' GROUP BY 1');
 EXECUTE def;
END $$;
NOTIFY pgrst,'reload schema';
