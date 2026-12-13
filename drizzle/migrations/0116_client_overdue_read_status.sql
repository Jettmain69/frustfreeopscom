ALTER TABLE public.tasks ADD COLUMN client_overdue_read_at timestamptz;
CREATE OR REPLACE FUNCTION public.mark_overdue_tasks_read(_task_ids uuid[]) RETURNS timestamptz LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE uid uuid := auth.uid(); stamp timestamptz := now();
BEGIN
 IF uid IS NULL THEN RAISE EXCEPTION 'Sign in required'; END IF;
 UPDATE public.tasks SET client_overdue_read_at=stamp WHERE client_id=uid AND id=ANY(_task_ids) AND (expired_at IS NOT NULL OR (status NOT IN ('submitted','disputed','approved','resolved','taken_down','cancelled','declined') AND CASE WHEN status='locked' THEN CASE WHEN revision_note IS NOT NULL THEN lock_expires_at ELSE least(lock_expires_at,deadline) END ELSE deadline END <= stamp));
 RETURN stamp;
END $$;
REVOKE ALL ON FUNCTION public.mark_overdue_tasks_read(uuid[]) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.mark_overdue_tasks_read(uuid[]) TO authenticated,service_role;