ALTER TABLE public.milestone_submissions ADD COLUMN evidence_file_path text;

DROP FUNCTION public.submit_milestone(uuid, text, text);
CREATE OR REPLACE FUNCTION public.submit_milestone(_milestone_id uuid, _note text, _url text, _file_path text DEFAULT NULL) RETURNS public.blueprint_milestones
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE uid uuid := (select auth.uid()); m public.blueprint_milestones; b public.project_blueprints; t public.tasks; is_final boolean;
  note text := btrim(coalesce(_note, '')); url text := nullif(btrim(coalesce(_url, '')), ''); file text := nullif(btrim(coalesce(_file_path, '')), '');
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Sign in to submit'; END IF;
  SELECT * INTO m FROM public.blueprint_milestones WHERE id = _milestone_id FOR UPDATE;
  IF NOT FOUND OR m.worker_id <> uid THEN RAISE EXCEPTION 'Milestone not found'; END IF;
  SELECT * INTO b FROM public.project_blueprints WHERE id = m.blueprint_id;
  SELECT * INTO t FROM public.tasks WHERE id = m.task_id FOR UPDATE;
  IF b.status <> 'agreed' THEN RAISE EXCEPTION 'Both parties must confirm the milestone plan first'; END IF;
  IF t.locked_by IS DISTINCT FROM uid OR t.status NOT IN ('locked','submitted') THEN RAISE EXCEPTION 'Phases can be submitted only while the task is in progress'; END IF;
  IF m.status NOT IN ('pending','revision_requested') THEN RAISE EXCEPTION 'This phase is already submitted or verified'; END IF;
  -- Phases are handed over in order: every earlier phase needs its upload first.
  IF EXISTS (SELECT 1 FROM public.blueprint_milestones e WHERE e.blueprint_id = m.blueprint_id AND e.sequence < m.sequence AND e.status = 'pending') THEN
    RAISE EXCEPTION 'Upload the earlier phase first';
  END IF;
  IF url IS NULL AND file IS NULL THEN RAISE EXCEPTION 'Add a link to your work or upload a file'; END IF;
  IF length(note) > 4000 THEN RAISE EXCEPTION 'The note is too long'; END IF;
  IF url IS NOT NULL AND (NOT public.is_secure_link(url) OR length(url) > 500) THEN RAISE EXCEPTION 'The link must start with https://'; END IF;
  IF file IS NOT NULL AND (split_part(file, '/', 1) <> m.task_id::text OR length(file) > 500) THEN RAISE EXCEPTION 'Invalid file'; END IF;
  is_final := m.sequence = (SELECT max(sequence) FROM public.blueprint_milestones WHERE blueprint_id = m.blueprint_id);
  IF is_final AND t.status = 'locked' AND t.lock_expires_at IS NOT NULL AND t.lock_expires_at < now() THEN RAISE EXCEPTION 'This task is not locked to you or the lock has expired'; END IF;
  INSERT INTO public.milestone_submissions(milestone_id, task_id, client_id, worker_id, version, note, evidence_url, evidence_file_path)
  VALUES (m.id, m.task_id, m.client_id, uid, coalesce((SELECT max(version) FROM public.milestone_submissions WHERE milestone_id = m.id), 0) + 1, note, url, file);
  UPDATE public.blueprint_milestones SET status = 'submitted' WHERE id = m.id RETURNING * INTO m;
  IF is_final AND t.status = 'locked' THEN
    -- The final phase is the delivery: the whole project goes to the client's review, exactly as submit_task_work does.
    UPDATE public.tasks SET status = 'submitted'::public.task_status, revision_note = NULL WHERE id = t.id;
    INSERT INTO public.submissions(task_id, worker_id, deliverable_text, deliverable_url, deliverable_file_path) VALUES (t.id, uid, nullif(note, ''), url, file);
    PERFORM public.milestone_notify(m.client_id, m.task_id, 'work_submitted', 'The worker uploaded the final phase. The whole project is ready for your review and approval.');
  ELSE
    PERFORM public.milestone_notify(m.client_id, m.task_id, 'milestone_submitted', 'Phase ' || m.sequence || ' ("' || m.title || '") was uploaded. You can open the link or file in the Milestones tab.');
  END IF;
  RETURN m;
END $$;
REVOKE EXECUTE ON FUNCTION public.submit_milestone(uuid, text, text, text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.submit_milestone(uuid, text, text, text) TO authenticated;

CREATE OR REPLACE FUNCTION public.submit_task_work(_task_id uuid, _deliverable_text text, _deliverable_url text, _deliverable_file_path text DEFAULT NULL::text)
 RETURNS public.submissions
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $$
DECLARE
  current_user_id uuid := (SELECT auth.uid());
  new_submission public.submissions; t public.tasks;
  clean_text text := NULLIF(BTRIM(COALESCE(_deliverable_text, '')), '');
  clean_url text := NULLIF(BTRIM(COALESCE(_deliverable_url, '')), '');
  clean_file text := NULLIF(BTRIM(COALESCE(_deliverable_file_path, '')), '');
BEGIN
  IF clean_url IS NULL AND clean_file IS NULL THEN RAISE EXCEPTION 'Add a link to your work or upload a file'; END IF;
  IF clean_url IS NOT NULL AND (NOT public.is_secure_link(clean_url) OR length(clean_url) > 500) THEN RAISE EXCEPTION 'Links must start with https://'; END IF;
  IF clean_file IS NOT NULL AND split_part(clean_file, '/', 1) <> _task_id::text THEN RAISE EXCEPTION 'Invalid file'; END IF;
  -- A task with an agreed plan is delivered phase by phase; the final phase sends the whole project for review.
  IF EXISTS (SELECT 1 FROM public.project_blueprints b JOIN public.blueprint_milestones m ON m.blueprint_id = b.id
             WHERE b.task_id = _task_id AND b.status = 'agreed' AND m.status = 'pending') THEN
    RAISE EXCEPTION 'Upload your work for each phase in the Milestones tab first. The final phase sends the whole project for review.';
  END IF;
  UPDATE public.tasks SET status = 'submitted'::public.task_status, revision_note = NULL
  WHERE id = _task_id AND status = 'locked'::public.task_status
    AND locked_by = current_user_id AND (lock_expires_at IS NULL OR lock_expires_at >= now())
  RETURNING * INTO t;
  IF NOT FOUND THEN RAISE EXCEPTION 'This task is not locked to you or the lock has expired'; END IF;
  INSERT INTO public.submissions (task_id, worker_id, deliverable_text, deliverable_url, deliverable_file_path)
  VALUES (_task_id, current_user_id, clean_text, clean_url, clean_file) RETURNING * INTO new_submission;
  INSERT INTO public.worker_notifications(worker_id,task_id,kind,title,body)
  VALUES (t.client_id, t.id, 'work_submitted', t.title, 'The worker submitted their work. Review the link, files and notes on your dashboard.')
  ON CONFLICT(worker_id,task_id,kind) DO UPDATE SET read_at=NULL, created_at=now(), body=EXCLUDED.body;
  RETURN new_submission;
END; $$;