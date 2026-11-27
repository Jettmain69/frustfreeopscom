CREATE OR REPLACE FUNCTION public.release_expired_locks()
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE n integer;
BEGIN
  UPDATE public.tasks t
  SET status = 'open'::public.task_status, locked_by = NULL, locked_at = NULL, lock_expires_at = NULL
  WHERE t.status = 'locked'::public.task_status
    AND t.lock_expires_at IS NOT NULL AND t.lock_expires_at < now()
    AND NOT EXISTS (SELECT 1 FROM public.submissions s WHERE s.task_id = t.id);
  GET DIAGNOSTICS n = ROW_COUNT;
  RETURN n;
END; $$;
REVOKE EXECUTE ON FUNCTION public.release_expired_locks() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.release_expired_locks() TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.lock_task(_task_id uuid)
RETURNS public.tasks LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE
  current_user_id uuid := (SELECT auth.uid());
  locked_task public.tasks;
BEGIN
  IF current_user_id IS NULL OR NOT EXISTS (
    SELECT 1 FROM public.user_roles WHERE user_id = current_user_id AND role = 'worker'::public.app_role
  ) THEN
    RAISE EXCEPTION 'Only workers can lock tasks';
  END IF;
  PERFORM public.release_expired_locks();
  UPDATE public.tasks
  SET status = 'locked'::public.task_status,
      locked_by = current_user_id,
      locked_at = now(),
      lock_expires_at = now() + CASE WHEN price < 20 THEN interval '2 hours' ELSE interval '24 hours' END
  WHERE id = _task_id AND status = 'open'::public.task_status
  RETURNING * INTO locked_task;
  IF NOT FOUND THEN RAISE EXCEPTION 'This task is no longer available'; END IF;
  RETURN locked_task;
END; $$;

CREATE OR REPLACE FUNCTION public.submit_task_work(_task_id uuid, _deliverable_text text, _deliverable_url text)
RETURNS public.submissions LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE
  current_user_id uuid := (SELECT auth.uid());
  new_submission public.submissions;
  clean_text text := NULLIF(BTRIM(COALESCE(_deliverable_text, '')), '');
  clean_url text := NULLIF(BTRIM(COALESCE(_deliverable_url, '')), '');
BEGIN
  IF clean_text IS NULL AND clean_url IS NULL THEN
    RAISE EXCEPTION 'Add a description or a link to your work';
  END IF;
  UPDATE public.tasks SET status = 'submitted'::public.task_status
  WHERE id = _task_id AND status = 'locked'::public.task_status
    AND locked_by = current_user_id AND (lock_expires_at IS NULL OR lock_expires_at >= now());
  IF NOT FOUND THEN RAISE EXCEPTION 'This task is not locked to you or the lock has expired'; END IF;
  INSERT INTO public.submissions (task_id, worker_id, deliverable_text, deliverable_url)
  VALUES (_task_id, current_user_id, clean_text, clean_url)
  RETURNING * INTO new_submission;
  RETURN new_submission;
END; $$;
REVOKE EXECUTE ON FUNCTION public.submit_task_work(uuid, text, text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.submit_task_work(uuid, text, text) TO authenticated, service_role;