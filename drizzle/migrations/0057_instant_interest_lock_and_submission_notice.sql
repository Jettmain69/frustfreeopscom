CREATE OR REPLACE FUNCTION public.lock_task_to_worker_internal(_task_id uuid, _worker_id uuid)
RETURNS public.tasks LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE t public.tasks;
BEGIN
 SELECT * INTO t FROM public.tasks WHERE id=_task_id;
 IF t.paid_at IS NULL OR t.payment_reference IS NULL THEN RAISE EXCEPTION 'Payment must be confirmed before work starts'; END IF;
 UPDATE public.tasks SET status='locked', locked_by=_worker_id, locked_at=now(), active_negotiation_id=NULL,
  lock_expires_at = now() + CASE WHEN t.price < 20 THEN interval '2 hours' ELSE interval '24 hours' END
 WHERE id=_task_id RETURNING * INTO t;
 INSERT INTO public.worker_notifications(worker_id,task_id,kind,title,body) VALUES
  (_worker_id,t.id,'direct_selected',t.title,'The task is locked to you and your work timer has started. Chat is open.'),
  (t.client_id,t.id,'worker_assigned',t.title,'A worker is now assigned and working on your task. Chat is open.')
 ON CONFLICT(worker_id,task_id,kind) DO UPDATE SET read_at=NULL, created_at=now(), body=EXCLUDED.body;
 RETURN t;
END $$;
REVOKE EXECUTE ON FUNCTION public.lock_task_to_worker_internal(uuid,uuid) FROM public, anon, authenticated;

CREATE OR REPLACE FUNCTION public.start_task_negotiation(_task_id uuid)
RETURNS public.task_negotiations LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $function$
DECLARE t public.tasks; n public.task_negotiations; uid uuid := (select auth.uid()); client_pro boolean;
BEGIN
 IF uid IS NULL OR NOT EXISTS(SELECT 1 FROM public.user_roles WHERE user_id=uid AND role='worker') THEN RAISE EXCEPTION 'Only workers can express interest'; END IF;
 IF NOT public.worker_payout_verified(uid) THEN RAISE EXCEPTION 'Complete automated payout verification to start taking tasks.'; END IF;
 PERFORM public.initialize_worker_task_access();
 IF EXISTS(SELECT 1 FROM public.tasks WHERE id=_task_id AND approved_price>(public.plan_config()->>'high_value_threshold')::numeric) AND public.current_plan()<>'pro' AND NOT _task_id=ANY(public.current_worker_task_ids()) THEN RAISE EXCEPTION 'Upgrade to Pro to see all high-value tasks'; END IF;
 PERFORM public.release_expired_locks();
 SELECT * INTO t FROM public.tasks WHERE id=_task_id FOR UPDATE;
 IF NOT FOUND OR t.status<>'open' OR t.active_negotiation_id IS NOT NULL THEN RAISE EXCEPTION 'This task is already taken or unavailable'; END IF;
 IF t.client_id=uid THEN RAISE EXCEPTION 'You cannot take your own task'; END IF;
 IF t.deadline IS NOT NULL AND t.deadline<=now() THEN RAISE EXCEPTION 'The task deadline has passed'; END IF;
 IF EXISTS(SELECT 1 FROM public.task_negotiations WHERE task_id=_task_id AND worker_id=uid AND status='declined') THEN RAISE EXCEPTION 'The client has declined your interest in this task'; END IF;
 SELECT coalesce(plan,'free')='pro' INTO client_pro FROM public.profiles WHERE user_id=t.client_id;
 IF coalesce(client_pro,false) THEN
  INSERT INTO public.task_negotiations(task_id,worker_id,client_id) VALUES(t.id,uid,t.client_id) RETURNING * INTO n;
  UPDATE public.tasks SET active_negotiation_id=n.id WHERE id=t.id;
  INSERT INTO public.worker_notifications(worker_id,task_id,kind,title,body) VALUES(t.client_id,t.id,'worker_interested',t.title,'A worker is interested. Accept or decline them from your dashboard.')
  ON CONFLICT(worker_id,task_id,kind) DO UPDATE SET read_at=NULL, created_at=now();
 ELSE
  INSERT INTO public.task_negotiations(task_id,worker_id,client_id,status,decided_at) VALUES(t.id,uid,t.client_id,'accepted',now()) RETURNING * INTO n;
  PERFORM public.lock_task_to_worker_internal(t.id, uid);
 END IF;
 RETURN n;
END; $function$;

CREATE OR REPLACE FUNCTION public.decide_task_negotiation(_negotiation_id uuid, _accept boolean)
RETURNS public.tasks LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $function$
DECLARE t public.tasks; n public.task_negotiations;
BEGIN
 SELECT t0.* INTO t FROM public.tasks t0 JOIN public.task_negotiations n0 ON n0.task_id=t0.id WHERE n0.id=_negotiation_id FOR UPDATE OF t0;
 IF NOT FOUND OR (select auth.uid()) IS NULL OR t.client_id<>(select auth.uid()) OR NOT EXISTS(SELECT 1 FROM public.user_roles WHERE user_id=(select auth.uid()) AND role='client') THEN RAISE EXCEPTION 'Only the task client can decide'; END IF;
 SELECT * INTO n FROM public.task_negotiations WHERE id=_negotiation_id FOR UPDATE;
 IF n.status<>'active' OR t.active_negotiation_id IS DISTINCT FROM n.id OR t.status<>'open' THEN RAISE EXCEPTION 'This request is no longer active'; END IF;
 IF _accept IS NULL THEN RAISE EXCEPTION 'Choose accept or decline'; END IF;
 IF _accept THEN
  IF NOT EXISTS(SELECT 1 FROM public.user_roles r WHERE r.user_id=n.worker_id AND r.role='worker') OR NOT public.worker_payout_verified(n.worker_id) THEN RAISE EXCEPTION 'Worker identity verification is required'; END IF;
  IF t.deadline IS NOT NULL AND t.deadline<=now() THEN RAISE EXCEPTION 'The task deadline has passed; decline this worker'; END IF;
 END IF;
 UPDATE public.task_negotiations SET status=CASE WHEN _accept THEN 'accepted' ELSE 'declined' END,decided_at=now() WHERE id=n.id;
 IF _accept THEN PERFORM public.lock_task_to_worker_internal(t.id, n.worker_id);
 ELSE UPDATE public.tasks SET active_negotiation_id=NULL WHERE id=t.id; END IF;
 SELECT * INTO t FROM public.tasks WHERE id=t.id;
 RETURN t;
END; $function$;

CREATE OR REPLACE FUNCTION public.submit_task_work(_task_id uuid, _deliverable_text text, _deliverable_url text, _deliverable_file_path text DEFAULT NULL::text)
RETURNS public.submissions LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $function$
DECLARE
  current_user_id uuid := (SELECT auth.uid());
  new_submission public.submissions; t public.tasks;
  clean_text text := NULLIF(BTRIM(COALESCE(_deliverable_text, '')), '');
  clean_url text := NULLIF(BTRIM(COALESCE(_deliverable_url, '')), '');
  clean_file text := NULLIF(BTRIM(COALESCE(_deliverable_file_path, '')), '');
BEGIN
  IF NOT public.is_drive_link(clean_url) THEN RAISE EXCEPTION 'Add a Google Drive link to your work'; END IF;
  IF clean_file IS NOT NULL AND split_part(clean_file, '/', 1) <> _task_id::text THEN RAISE EXCEPTION 'Invalid file'; END IF;
  UPDATE public.tasks SET status = 'submitted'::public.task_status, revision_note = NULL
  WHERE id = _task_id AND status = 'locked'::public.task_status
    AND locked_by = current_user_id AND (lock_expires_at IS NULL OR lock_expires_at >= now())
  RETURNING * INTO t;
  IF NOT FOUND THEN RAISE EXCEPTION 'This task is not locked to you or the lock has expired'; END IF;
  INSERT INTO public.submissions (task_id, worker_id, deliverable_text, deliverable_url, deliverable_file_path)
  VALUES (_task_id, current_user_id, clean_text, clean_url, clean_file) RETURNING * INTO new_submission;
  INSERT INTO public.worker_notifications(worker_id,task_id,kind,title,body)
  VALUES (t.client_id, t.id, 'work_submitted', t.title, 'The worker submitted their work. Review the Drive link, files and notes on your dashboard.')
  ON CONFLICT(worker_id,task_id,kind) DO UPDATE SET read_at=NULL, created_at=now();
  RETURN new_submission;
END; $function$;

COMMENT ON COLUMN public.task_negotiations.expires_at IS 'DEPRECATED: interest requests no longer expire; ignored by the app.';