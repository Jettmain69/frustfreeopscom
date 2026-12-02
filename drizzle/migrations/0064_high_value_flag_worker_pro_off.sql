CREATE TABLE public.platform_config (
  key text PRIMARY KEY,
  enabled boolean NOT NULL DEFAULT false,
  description text,
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid
);
GRANT SELECT ON public.platform_config TO authenticated;
GRANT ALL ON public.platform_config TO service_role;
ALTER TABLE public.platform_config ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Signed-in members can read platform flags" ON public.platform_config FOR SELECT TO authenticated USING (true);
INSERT INTO public.platform_config(key, enabled, description) VALUES
  ('high_value_tasks_enabled', false, 'Scheduled / high-value ($400+) projects: call booking, meeting links, budget finalization, Project Protection and dynamic checkout.');

CREATE FUNCTION public.feature_enabled(_key text) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO '' AS $fn$
  SELECT coalesce((SELECT enabled FROM public.platform_config WHERE key = _key), false)
$fn$;
REVOKE EXECUTE ON FUNCTION public.feature_enabled(text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.feature_enabled(text) TO authenticated, service_role;

-- Worker Pro paywall is paused, not removed: flip this to true to make $400+ projects Pro-only for workers again.
CREATE FUNCTION public.worker_pro_required() RETURNS boolean LANGUAGE sql IMMUTABLE SET search_path TO '' AS $fn$ SELECT false $fn$;
REVOKE EXECUTE ON FUNCTION public.worker_pro_required() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.worker_pro_required() TO authenticated, service_role;

DO $do$
DECLARE
  guard constant text := E'\nBEGIN\n IF NOT public.feature_enabled(''high_value_tasks_enabled'') THEN RAISE EXCEPTION ''High-value scheduled projects are launching soon. Standard tasks are live now.''; END IF;\n';
  fn text; d text; n text;
  edits text[][] := ARRAY[
    ['book_task_call', 'IF public.current_plan()<>''pro'' THEN RAISE', 'IF public.worker_pro_required() AND public.current_plan()<>''pro'' THEN RAISE'],
    ['scheduling_task_board', 'IF public.current_plan()<>''pro'' THEN RETURN', 'IF NOT public.feature_enabled(''high_value_tasks_enabled'') OR (public.worker_pro_required() AND public.current_plan()<>''pro'') THEN RETURN'],
    ['scheduled_project_count', ' RETURN (SELECT count(*)::integer', E' IF NOT public.feature_enabled(''high_value_tasks_enabled'') THEN RETURN 0; END IF;\n RETURN (SELECT count(*)::integer'],
    ['submit_task_placement', '   PERFORM 1 FROM public.profiles WHERE user_id=uid FOR UPDATE;', E'   IF NOT public.feature_enabled(''high_value_tasks_enabled'') THEN RAISE EXCEPTION ''High-value scheduled projects are launching soon. Standard tasks are live now.''; END IF;\n   PERFORM 1 FROM public.profiles WHERE user_id=uid FOR UPDATE;'],
    ['submit_task_placement', 'project_protection=coalesce(_project_protection,false)', 'project_protection=(coalesce(_project_protection,false) AND public.feature_enabled(''high_value_tasks_enabled''))']
  ];
BEGIN
  FOREACH fn IN ARRAY ARRAY['book_task_call','set_task_time_slots','propose_task_budget','confirm_task_budget','set_call_meeting_link','set_task_protection'] LOOP
    SELECT pg_get_functiondef(p.oid) INTO STRICT d FROM pg_proc p WHERE p.pronamespace='public'::regnamespace AND p.proname=fn;
    n := regexp_replace(d, E'\nBEGIN\n', guard);
    IF n = d THEN RAISE EXCEPTION 'Guard not inserted in %', fn; END IF;
    EXECUTE n;
  END LOOP;
  FOR i IN 1..array_length(edits,1) LOOP
    SELECT pg_get_functiondef(p.oid) INTO STRICT d FROM pg_proc p WHERE p.pronamespace='public'::regnamespace AND p.proname=edits[i][1];
    IF strpos(d, edits[i][2]) = 0 THEN RAISE EXCEPTION 'Edit % not found in %', i, edits[i][1]; END IF;
    EXECUTE replace(d, edits[i][2], edits[i][3]);
  END LOOP;
END $do$;