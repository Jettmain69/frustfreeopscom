ALTER TABLE public.submissions ADD COLUMN deliverable_file_path text;
ALTER TABLE public.tasks ADD COLUMN revision_note text;
ALTER TABLE public.tasks ADD COLUMN flagged_for_admin boolean NOT NULL DEFAULT false;
ALTER TABLE public.tasks ADD COLUMN dispute_reason text;

CREATE POLICY "Lock holders upload submission files" ON storage.objects FOR INSERT TO authenticated
WITH CHECK (bucket_id = 'submission-files' AND EXISTS (
  SELECT 1 FROM public.tasks t WHERE t.id::text = (storage.foldername(name))[1]
    AND t.locked_by = (select auth.uid()) AND t.status = 'locked'::public.task_status));
CREATE POLICY "Task participants read submission files" ON storage.objects FOR SELECT TO authenticated
USING (bucket_id = 'submission-files' AND EXISTS (
  SELECT 1 FROM public.tasks t WHERE t.id::text = (storage.foldername(name))[1]
    AND (t.locked_by = (select auth.uid()) OR t.client_id = (select auth.uid()))));

DROP FUNCTION IF EXISTS public.submit_task_work(uuid, text, text);
CREATE FUNCTION public.submit_task_work(_task_id uuid, _deliverable_text text, _deliverable_url text, _deliverable_file_path text DEFAULT NULL)
RETURNS public.submissions LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE
  current_user_id uuid := (SELECT auth.uid());
  new_submission public.submissions;
  clean_text text := NULLIF(BTRIM(COALESCE(_deliverable_text, '')), '');
  clean_url text := NULLIF(BTRIM(COALESCE(_deliverable_url, '')), '');
  clean_file text := NULLIF(BTRIM(COALESCE(_deliverable_file_path, '')), '');
BEGIN
  IF clean_text IS NULL AND clean_url IS NULL AND clean_file IS NULL THEN
    RAISE EXCEPTION 'Add notes, a file or a link';
  END IF;
  IF clean_file IS NOT NULL AND split_part(clean_file, '/', 1) <> _task_id::text THEN
    RAISE EXCEPTION 'Invalid file';
  END IF;
  UPDATE public.tasks SET status = 'submitted'::public.task_status, revision_note = NULL
  WHERE id = _task_id AND status = 'locked'::public.task_status
    AND locked_by = current_user_id AND (lock_expires_at IS NULL OR lock_expires_at >= now());
  IF NOT FOUND THEN RAISE EXCEPTION 'This task is not locked to you or the lock has expired'; END IF;
  INSERT INTO public.submissions (task_id, worker_id, deliverable_text, deliverable_url, deliverable_file_path)
  VALUES (_task_id, current_user_id, clean_text, clean_url, clean_file)
  RETURNING * INTO new_submission;
  RETURN new_submission;
END; $$;
REVOKE EXECUTE ON FUNCTION public.submit_task_work(uuid, text, text, text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.submit_task_work(uuid, text, text, text) TO authenticated, service_role;

CREATE FUNCTION public.review_submission(_task_id uuid, _action text, _comment text DEFAULT NULL)
RETURNS public.tasks LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE
  current_user_id uuid := (SELECT auth.uid());
  clean_comment text := NULLIF(BTRIM(COALESCE(_comment, '')), '');
  result public.tasks;
BEGIN
  IF _action NOT IN ('approve', 'revision', 'dispute') THEN RAISE EXCEPTION 'Unknown action'; END IF;
  IF _action = 'revision' AND clean_comment IS NULL THEN RAISE EXCEPTION 'Explain what needs to change'; END IF;
  IF clean_comment IS NOT NULL AND length(clean_comment) > 2000 THEN RAISE EXCEPTION 'Comment is too long'; END IF;
  UPDATE public.tasks SET
    status = CASE _action WHEN 'approve' THEN 'approved'::public.task_status
                          WHEN 'dispute' THEN 'disputed'::public.task_status
                          ELSE 'locked'::public.task_status END,
    revision_note = CASE WHEN _action = 'revision' THEN clean_comment ELSE NULL END,
    lock_expires_at = CASE WHEN _action = 'revision'
      THEN now() + CASE WHEN price < 20 THEN interval '2 hours' ELSE interval '24 hours' END
      ELSE lock_expires_at END,
    flagged_for_admin = (_action = 'dispute'),
    dispute_reason = CASE WHEN _action = 'dispute' THEN clean_comment ELSE NULL END
  WHERE id = _task_id AND client_id = current_user_id AND status = 'submitted'::public.task_status
  RETURNING * INTO result;
  IF NOT FOUND THEN RAISE EXCEPTION 'This task is not awaiting your review'; END IF;
  RETURN result;
END; $$;
REVOKE EXECUTE ON FUNCTION public.review_submission(uuid, text, text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.review_submission(uuid, text, text) TO authenticated, service_role;