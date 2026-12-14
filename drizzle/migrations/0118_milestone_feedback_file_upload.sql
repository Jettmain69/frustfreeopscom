ALTER TABLE public.milestone_reviews ADD COLUMN attachment_path text, ADD COLUMN attachment_name text;
CREATE POLICY "Clients upload milestone feedback files" ON storage.objects FOR INSERT TO authenticated WITH CHECK (bucket_id = 'submission-files' AND (storage.foldername(name))[2] = 'feedback' AND (storage.foldername(name))[3] = (select auth.uid())::text AND EXISTS (SELECT 1 FROM public.tasks t WHERE t.id::text = (storage.foldername(name))[1] AND t.client_id = (select auth.uid()) AND t.locked_by IS NOT NULL AND t.status::text IN ('locked','submitted')));
CREATE FUNCTION public.review_milestone_with_file(_milestone_id uuid, _verify boolean, _feedback text, _attachment_path text, _attachment_name text) RETURNS public.blueprint_milestones LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE uid uuid := (select auth.uid()); m public.blueprint_milestones; t public.tasks; s public.milestone_submissions; fb text := nullif(btrim(coalesce(_feedback, '')), ''); p text := nullif(btrim(coalesce(_attachment_path,'')), ''); nm text := nullif(btrim(coalesce(_attachment_name,'')), '');
BEGIN
  IF uid IS NULL OR _verify IS NULL THEN RAISE EXCEPTION 'Sign in and choose verify or request a revision'; END IF;
  SELECT * INTO m FROM public.blueprint_milestones WHERE id = _milestone_id FOR UPDATE;
  IF NOT FOUND OR m.client_id <> uid THEN RAISE EXCEPTION 'Milestone not found'; END IF;
  SELECT * INTO t FROM public.tasks WHERE id = m.task_id;
  IF t.status NOT IN ('locked','submitted') THEN RAISE EXCEPTION 'Milestones can be reviewed only while the task is in progress'; END IF;
  IF m.status <> 'submitted' THEN RAISE EXCEPTION 'There is no submission waiting for review'; END IF;
  SELECT * INTO s FROM public.milestone_submissions WHERE milestone_id = m.id ORDER BY version DESC LIMIT 1;
  IF length(coalesce(fb, '')) > 4000 THEN RAISE EXCEPTION 'Feedback is too long'; END IF;
  IF (p IS NULL) <> (nm IS NULL) OR length(coalesce(nm,'')) > 200 THEN RAISE EXCEPTION 'Choose a file with a valid name'; END IF;
  IF p IS NOT NULL AND (split_part(p,'/',1) <> m.task_id::text OR split_part(p,'/',2) <> 'feedback' OR split_part(p,'/',3) <> uid::text OR NOT EXISTS (SELECT 1 FROM storage.objects o WHERE o.bucket_id='submission-files' AND o.name=p AND o.owner_id=uid::text)) THEN RAISE EXCEPTION 'Upload your feedback file for this task first'; END IF;
  IF _verify THEN
    INSERT INTO public.milestone_reviews(submission_id, milestone_id, task_id, client_id, worker_id, decision, feedback, revision_round, attachment_path, attachment_name)
    VALUES (s.id, m.id, m.task_id, uid, m.worker_id, 'verified', fb, m.revision_rounds_used, p, nm);
    UPDATE public.blueprint_milestones SET status = 'verified', verified_at = now() WHERE id = m.id RETURNING * INTO m;
    PERFORM public.milestone_notify(m.worker_id, m.task_id, 'milestone_reviewed', 'Milestone ' || m.sequence || ' ("' || m.title || '") was verified by the client.');
  ELSE
    IF fb IS NULL OR length(fb) < 10 THEN RAISE EXCEPTION 'Explain what must change against the acceptance criteria (at least 10 characters)'; END IF;
    IF m.revision_rounds_used >= public.milestone_revision_limit() THEN RAISE EXCEPTION 'Both included revision rounds are used. Verify the milestone or raise a dispute.'; END IF;
    INSERT INTO public.milestone_reviews(submission_id, milestone_id, task_id, client_id, worker_id, decision, feedback, revision_round, attachment_path, attachment_name)
    VALUES (s.id, m.id, m.task_id, uid, m.worker_id, 'revision_requested', fb, m.revision_rounds_used + 1, p, nm);
    UPDATE public.blueprint_milestones SET status = 'revision_requested', revision_rounds_used = revision_rounds_used + 1 WHERE id = m.id RETURNING * INTO m;
    PERFORM public.milestone_notify(m.worker_id, m.task_id, 'milestone_reviewed', 'The client requested a revision on milestone ' || m.sequence || ' ("' || m.title || '").');
  END IF;
  RETURN m;
END $$;
REVOKE ALL ON FUNCTION public.review_milestone_with_file(uuid,boolean,text,text,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.review_milestone_with_file(uuid,boolean,text,text,text) TO authenticated;
CREATE OR REPLACE FUNCTION public.review_milestone(_milestone_id uuid, _verify boolean, _feedback text) RETURNS public.blueprint_milestones LANGUAGE sql SECURITY DEFINER SET search_path TO '' AS $$ SELECT public.review_milestone_with_file(_milestone_id,_verify,_feedback,NULL,NULL) $$;
REVOKE ALL ON FUNCTION public.review_milestone(uuid,boolean,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.review_milestone(uuid,boolean,text) TO authenticated;