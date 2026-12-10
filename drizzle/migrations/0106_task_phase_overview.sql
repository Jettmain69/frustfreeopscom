-- Phases for the progress line on task cards, for several tasks at once.
-- Open tasks already publish their plan to signed-in members (task_public_plan); otherwise only the client, the assigned worker and staff.
CREATE OR REPLACE FUNCTION public.task_phase_overview(_task_ids uuid[])
RETURNS TABLE(task_id uuid, sequence integer, title text, status text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO '' AS $$
  SELECT m.task_id, m.sequence, m.title, m.status::text
  FROM public.blueprint_milestones m
  JOIN public.project_blueprints b ON b.id = m.blueprint_id AND b.status IN ('proposed','agreed')
  JOIN public.tasks t ON t.id = m.task_id
  WHERE m.task_id = ANY(_task_ids)
    AND (select auth.uid()) IS NOT NULL
    AND (t.status = 'open' OR t.client_id = (select auth.uid()) OR t.locked_by = (select auth.uid()) OR (select public.is_admin()))
  ORDER BY m.task_id, m.sequence;
$$;
REVOKE EXECUTE ON FUNCTION public.task_phase_overview(uuid[]) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.task_phase_overview(uuid[]) TO authenticated;