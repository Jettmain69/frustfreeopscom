-- Owner's rule (7 Dec 2026): every phase needs the work attached (a link or a file) before it counts as complete.
CREATE OR REPLACE FUNCTION public.submit_milestone(_milestone_id uuid, _note text, _url text, _file_path text DEFAULT NULL::text)
 RETURNS public.blueprint_milestones
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE uid uuid := (select auth.uid()); m public.blueprint_milestones; b public.project_blueprints; t public.tasks; is_final boolean;
  note text := btrim(coalesce(_note, '')); url text := nullif(btrim(coalesce(_url, '')), ''); file text := nullif(btrim(coalesce(_file_path, '')), '');
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Sign in to submit'; END IF;
  SELECT * INTO m FROM public.blueprint_milestones WHERE id = _milestone_id FOR UPDATE;
  IF NOT FOUND OR m.worker_id <> uid THEN RAISE EXCEPTION 'Milestone not found'; END IF;
  SELECT * INTO b FROM public.project_blueprints WHERE id = m.blueprint_id;
  SELECT * INTO t FROM public.tasks WHERE id = m.task_id FOR UPDATE;
  IF b.status <> 'agreed' THEN RAISE EXCEPTION 'Both parties must confirm the milestone plan first'; END IF;
  IF t.locked_by IS DISTINCT FROM uid OR t.status NOT IN ('locked','submitted') THEN RAISE EXCEPTION 'Phases can be completed only while the task is in progress'; END IF;
  IF m.status NOT IN ('pending','revision_requested') THEN RAISE EXCEPTION 'This phase is already completed or verified'; END IF;
  IF EXISTS (SELECT 1 FROM public.blueprint_milestones e WHERE e.blueprint_id = m.blueprint_id AND e.sequence < m.sequence AND e.status = 'pending') THEN
    RAISE EXCEPTION 'Complete the earlier phase first';
  END IF;
  is_final := m.sequence = (SELECT max(sequence) FROM public.blueprint_milestones WHERE blueprint_id = m.blueprint_id);
  IF url IS NULL AND file IS NULL THEN RAISE EXCEPTION 'Add a link to your work or upload a file to complete this phase'; END IF;
  IF length(note) > 4000 THEN RAISE EXCEPTION 'The note is too long'; END IF;
  IF url IS NOT NULL AND (NOT public.is_secure_link(url) OR length(url) > 500) THEN RAISE EXCEPTION 'The link must start with https://'; END IF;
  IF file IS NOT NULL AND (split_part(file, '/', 1) <> m.task_id::text OR length(file) > 500) THEN RAISE EXCEPTION 'Invalid file'; END IF;
  IF is_final AND t.status = 'locked' AND t.lock_expires_at IS NOT NULL AND t.lock_expires_at < now() THEN RAISE EXCEPTION 'This task is not locked to you or the lock has expired'; END IF;
  INSERT INTO public.milestone_submissions(milestone_id, task_id, client_id, worker_id, version, note, evidence_url, evidence_file_path)
  VALUES (m.id, m.task_id, m.client_id, uid, coalesce((SELECT max(version) FROM public.milestone_submissions WHERE milestone_id = m.id), 0) + 1, note, url, file);
  UPDATE public.blueprint_milestones SET status = 'submitted' WHERE id = m.id RETURNING * INTO m;
  IF is_final AND t.status = 'locked' THEN
    UPDATE public.tasks SET status = 'submitted'::public.task_status, revision_note = NULL WHERE id = t.id;
    INSERT INTO public.submissions(task_id, worker_id, deliverable_text, deliverable_url, deliverable_file_path) VALUES (t.id, uid, nullif(note, ''), url, file);
    PERFORM public.milestone_notify(m.client_id, m.task_id, 'work_submitted', 'The worker completed the final phase. The whole project is ready for your review and approval.');
  ELSE
    PERFORM public.milestone_notify(m.client_id, m.task_id, 'milestone_submitted', 'Phase ' || m.sequence || ' ("' || m.title || '") was marked complete by the worker. See the Progress tab of the task.');
  END IF;
  RETURN m;
END $function$;