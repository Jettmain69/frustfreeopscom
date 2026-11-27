ALTER TABLE public.tasks
  ADD CONSTRAINT tasks_title_length_check CHECK (char_length(btrim(title)) BETWEEN 1 AND 140),
  ADD CONSTRAINT tasks_description_length_check CHECK (char_length(btrim(description)) BETWEEN 1 AND 5000),
  ADD CONSTRAINT tasks_category_check CHECK (category IN ('Data Entry', 'Customer Support', 'Research', 'Content', 'Design', 'Other')),
  ADD CONSTRAINT tasks_price_positive_check CHECK (price > 0);

CREATE OR REPLACE FUNCTION public.lock_task(_task_id uuid)
RETURNS public.tasks
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  current_user_id uuid := (SELECT auth.uid());
  locked_task public.tasks;
BEGIN
  IF current_user_id IS NULL OR NOT EXISTS (
    SELECT 1
    FROM public.user_roles
    WHERE user_id = current_user_id
      AND role = 'worker'::public.app_role
  ) THEN
    RAISE EXCEPTION 'Only workers can lock tasks';
  END IF;

  UPDATE public.tasks
  SET
    status = 'locked'::public.task_status,
    locked_by = current_user_id,
    locked_at = now(),
    lock_expires_at = NULL
  WHERE id = _task_id
    AND status = 'open'::public.task_status
  RETURNING * INTO locked_task;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'This task is no longer available';
  END IF;

  RETURN locked_task;
END;
$$;

REVOKE ALL ON FUNCTION public.lock_task(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.lock_task(uuid) TO authenticated, service_role;