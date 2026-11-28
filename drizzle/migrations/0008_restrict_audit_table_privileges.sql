REVOKE ALL ON public.task_messages, public.task_events, public.task_assignments, public.dispute_resolutions FROM anon, authenticated;
GRANT SELECT ON public.task_messages, public.task_events, public.task_assignments, public.dispute_resolutions TO authenticated;
GRANT ALL ON public.task_messages, public.task_events, public.task_assignments, public.dispute_resolutions TO service_role;