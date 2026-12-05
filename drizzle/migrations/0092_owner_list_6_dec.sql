ALTER TABLE public.tasks ADD COLUMN IF NOT EXISTS rejected_at timestamptz, ADD COLUMN IF NOT EXISTS auto_approved_at timestamptz;
ALTER TABLE public.task_messages ADD COLUMN IF NOT EXISTS attachment_path text, ADD COLUMN IF NOT EXISTS attachment_name text;
ALTER TABLE public.dispute_evidence_links ADD COLUMN IF NOT EXISTS file_path text, ADD COLUMN IF NOT EXISTS file_name text;

ALTER TABLE public.worker_notifications DROP CONSTRAINT worker_notifications_kind_check;
ALTER TABLE public.worker_notifications ADD CONSTRAINT worker_notifications_kind_check CHECK (kind = ANY (ARRAY['premium_match','premium_selected','direct_selected','deadline_half','deadline_24h','deadline_2h','call_booked','budget_proposed','agreement_ready','task_cancelled','not_a_fit','work_submitted','worker_interested','worker_assigned','meeting_link','work_started','revision_requested','revision_responded','revision_decided','worker_declined','new_message','dispute_opened','blueprint_ready','milestone_submitted','milestone_reviewed','recording_added','reopen_requested','reopen_offer','reopen_agreed','reopen_declined','work_rejected','auto_approved']));

-- Several workers may be interested in one task at once.
ALTER TABLE public.task_negotiations DROP CONSTRAINT task_negotiations_status_check;
ALTER TABLE public.task_negotiations ADD CONSTRAINT task_negotiations_status_check CHECK (status = ANY (ARRAY['active','accepted','declined','closed']));
DROP INDEX IF EXISTS public.task_negotiations_one_active;
CREATE UNIQUE INDEX IF NOT EXISTS task_negotiations_one_active_per_worker ON public.task_negotiations (task_id, worker_id) WHERE status = 'active';

CREATE OR REPLACE FUNCTION public.close_other_interest() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
BEGIN
  IF OLD.status::text = 'open' AND NEW.status::text <> 'open' THEN
    UPDATE public.task_negotiations SET status = 'closed', decided_at = now() WHERE task_id = NEW.id AND status = 'active';
  END IF;
  RETURN NULL;
END $$;
DROP TRIGGER IF EXISTS close_other_interest ON public.tasks;
CREATE TRIGGER close_other_interest AFTER UPDATE OF status ON public.tasks FOR EACH ROW EXECUTE FUNCTION public.close_other_interest();

CREATE OR REPLACE FUNCTION public.start_task_negotiation(_task_id uuid)
 RETURNS task_negotiations LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $function$
-- Every client reviews each interested worker and accepts or declines; nothing is assigned automatically. Any number of workers may be interested at once.
DECLARE t public.tasks; n public.task_negotiations; uid uuid := (select auth.uid());
BEGIN
 IF uid IS NULL OR NOT EXISTS(SELECT 1 FROM public.user_roles WHERE user_id=uid AND role='worker') THEN RAISE EXCEPTION 'Only workers can express interest'; END IF;
 IF NOT public.worker_payout_verified(uid) THEN RAISE EXCEPTION 'Complete automated payout verification to start taking tasks.'; END IF;
 PERFORM public.release_expired_locks();
 SELECT * INTO t FROM public.tasks WHERE id=_task_id FOR UPDATE;
 IF NOT FOUND OR t.status<>'open' THEN RAISE EXCEPTION 'This task is already taken or unavailable'; END IF;
 IF t.client_id=uid THEN RAISE EXCEPTION 'You cannot take your own task'; END IF;
 IF t.deadline IS NOT NULL AND t.deadline<=now() THEN RAISE EXCEPTION 'The task deadline has passed'; END IF;
 IF EXISTS(SELECT 1 FROM public.task_negotiations WHERE task_id=_task_id AND worker_id=uid AND status='declined') THEN RAISE EXCEPTION 'The client has declined your interest in this task'; END IF;
 IF EXISTS(SELECT 1 FROM public.task_negotiations WHERE task_id=_task_id AND worker_id=uid AND status='active') THEN RAISE EXCEPTION 'You have already sent your interest in this task'; END IF;
 INSERT INTO public.task_negotiations(task_id,worker_id,client_id) VALUES(t.id,uid,t.client_id) RETURNING * INTO n;
 UPDATE public.tasks SET active_negotiation_id=COALESCE(active_negotiation_id,n.id) WHERE id=t.id;
 INSERT INTO public.worker_notifications(worker_id,task_id,kind,title,body) VALUES(t.client_id,t.id,'worker_interested',t.title,'A worker is interested. Review their profile, then accept or decline them from your dashboard.')
 ON CONFLICT(worker_id,task_id,kind) DO UPDATE SET read_at=NULL, created_at=now(), body=EXCLUDED.body;
 RETURN n;
END; $function$;

CREATE OR REPLACE FUNCTION public.decide_task_negotiation(_negotiation_id uuid, _accept boolean)
 RETURNS tasks LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $function$
DECLARE t public.tasks; n public.task_negotiations;
BEGIN
 SELECT t0.* INTO t FROM public.tasks t0 JOIN public.task_negotiations n0 ON n0.task_id=t0.id WHERE n0.id=_negotiation_id FOR UPDATE OF t0;
 IF NOT FOUND OR (select auth.uid()) IS NULL OR t.client_id<>(select auth.uid()) OR NOT EXISTS(SELECT 1 FROM public.user_roles WHERE user_id=(select auth.uid()) AND role='client') THEN RAISE EXCEPTION 'Only the task client can decide'; END IF;
 SELECT * INTO n FROM public.task_negotiations WHERE id=_negotiation_id FOR UPDATE;
 IF n.status<>'active' OR t.status<>'open' THEN RAISE EXCEPTION 'This request is no longer active'; END IF;
 IF _accept IS NULL THEN RAISE EXCEPTION 'Choose accept or decline'; END IF;
 IF _accept THEN
  IF NOT EXISTS(SELECT 1 FROM public.user_roles r WHERE r.user_id=n.worker_id AND r.role='worker') OR NOT public.worker_payout_verified(n.worker_id) THEN RAISE EXCEPTION 'Worker identity verification is required'; END IF;
  IF t.deadline IS NOT NULL AND t.deadline<=now() THEN RAISE EXCEPTION 'The task deadline has passed; decline this worker'; END IF;
 END IF;
 UPDATE public.task_negotiations SET status=CASE WHEN _accept THEN 'accepted' ELSE 'declined' END,decided_at=now() WHERE id=n.id;
 IF _accept THEN PERFORM public.lock_task_to_worker_internal(t.id, n.worker_id);
 ELSE UPDATE public.tasks SET active_negotiation_id=(SELECT x.id FROM public.task_negotiations x WHERE x.task_id=t.id AND x.status='active' ORDER BY x.started_at LIMIT 1) WHERE id=t.id; END IF;
 SELECT * INTO t FROM public.tasks WHERE id=t.id;
 RETURN t;
END; $function$;

CREATE OR REPLACE FUNCTION public.send_negotiation_message(_negotiation_id uuid, _body text)
 RETURNS task_messages LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $function$
DECLARE t public.tasks; n public.task_negotiations; result public.task_messages; sender_name text; flags text[]; uid uuid:=(select auth.uid());
BEGIN
 SELECT t0.* INTO t FROM public.tasks t0 JOIN public.task_negotiations n0 ON n0.task_id=t0.id WHERE n0.id=_negotiation_id FOR UPDATE OF t0;
 SELECT * INTO n FROM public.task_negotiations WHERE id=_negotiation_id;
 IF uid IS NULL OR n.id IS NULL OR (uid<>n.worker_id AND uid<>n.client_id) THEN RAISE EXCEPTION 'Only negotiation participants can message'; END IF;
 IF NOT ((n.status='active' AND t.status='open' AND now()<n.expires_at) OR (n.status='accepted' AND t.locked_by=n.worker_id AND t.status::text IN ('locked','submitted','approved','disputed','resolved'))) THEN RAISE EXCEPTION 'This conversation is closed or waiting for the client decision'; END IF;
 IF _body IS NULL OR length(btrim(_body)) NOT BETWEEN 1 AND 5000 THEN RAISE EXCEPTION 'Enter a message up to 5000 characters'; END IF;
 SELECT p.name INTO sender_name FROM public.profiles p WHERE p.user_id=uid;
 flags:=public.message_contact_flags(btrim(_body));
 INSERT INTO public.task_messages(task_id,negotiation_id,sender_id,sender_name,body,contact_flagged,flag_reasons) VALUES(t.id,n.id,uid,COALESCE(sender_name,'Participant'),btrim(_body),cardinality(flags)>0,flags) RETURNING * INTO result;
 RETURN result;
END; $function$;

CREATE OR REPLACE FUNCTION public.open_task_board(_fast boolean DEFAULT false)
 RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $function$
DECLARE uid uuid := (select auth.uid()); is_worker boolean;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Sign in required'; END IF;
  is_worker := public.active_role(uid)='worker';
  IF is_worker AND NOT public.worker_payout_verified(uid) THEN RAISE EXCEPTION 'Complete automated payout verification to start taking tasks.'; END IF;
  -- Urgent tasks live only in Dashtask (_fast); Home never lists them.
  RETURN coalesce((SELECT jsonb_agg(jsonb_build_object(
      'id',t.id,'title',t.title,'description',t.description,'category',t.category,'tags',t.tags,
      'price',coalesce(t.approved_price,t.price),'deadline',t.deadline,'created_at',t.created_at,
      'client_name',coalesce(nullif(btrim(p.name),''),'Client'),'client_avatar_url',p.avatar_url,
      'client_last_seen_at',p.last_seen_at,
      'is_funded',t.paid_at IS NOT NULL,
      'urgent',public.task_is_urgent(t.urgent,t.deadline,t.created_at),
      'has_plan',EXISTS(SELECT 1 FROM public.project_blueprints b WHERE b.task_id=t.id AND b.status IN ('proposed','agreed')),
      -- Only the caller's own request matters: other workers' interest never blocks a task.
      'awaiting_decision',EXISTS(SELECT 1 FROM public.task_negotiations n WHERE n.task_id=t.id AND n.worker_id=uid AND n.status='active'),
      'declined',EXISTS(SELECT 1 FROM public.task_negotiations n WHERE n.task_id=t.id AND n.worker_id=uid AND n.status='declined')) ORDER BY t.created_at DESC, t.id)
    FROM public.tasks t
    LEFT JOIN public.profiles p ON p.user_id=t.client_id
    WHERE t.status='open' AND (t.deadline IS NULL OR t.deadline>now())
      AND (NOT is_worker OR t.client_id<>uid)
      AND NOT EXISTS(SELECT 1 FROM public.hidden_tasks h WHERE h.worker_id=uid AND h.task_id=t.id)
      AND public.task_is_urgent(t.urgent,t.deadline,t.created_at) = coalesce(_fast,false)), '[]'::jsonb);
END $function$;

-- When the client who posted a task was last active (open tasks, or tasks the caller works or worked on).
CREATE OR REPLACE FUNCTION public.task_client_presence(_task_ids uuid[])
 RETURNS TABLE(task_id uuid, client_name text, last_seen_at timestamptz) LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO '' AS $$
  SELECT t.id, coalesce(nullif(btrim(p.name),''),'Client'), p.last_seen_at
  FROM public.tasks t JOIN public.profiles p ON p.user_id = t.client_id
  WHERE (select auth.uid()) IS NOT NULL AND t.id = ANY(_task_ids)
    AND (t.status::text = 'open' OR t.locked_by = (select auth.uid())
         OR EXISTS(SELECT 1 FROM public.task_assignments a WHERE a.task_id = t.id AND a.worker_id = (select auth.uid())))
$$;
REVOKE ALL ON FUNCTION public.task_client_presence(uuid[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.task_client_presence(uuid[]) TO authenticated, service_role;

-- Client review: approve, ask for a revision, reject (back to the worker, payment held) or dispute.
CREATE OR REPLACE FUNCTION public.review_submission(_task_id uuid, _action text, _comment text DEFAULT NULL::text)
 RETURNS tasks LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $function$
DECLARE uid uuid := (SELECT auth.uid()); c text := NULLIF(BTRIM(COALESCE(_comment,'')),''); t public.tasks; result public.tasks; back boolean := _action IN ('revision','reject');
BEGIN
 IF _action NOT IN ('approve','revision','reject','dispute') THEN RAISE EXCEPTION 'Unknown action'; END IF;
 IF _action='revision' AND c IS NULL THEN RAISE EXCEPTION 'Explain what needs to change'; END IF;
 IF _action='reject' AND c IS NULL THEN RAISE EXCEPTION 'Give the reason for rejecting this work'; END IF;
 IF c IS NOT NULL AND length(c) > 2000 THEN RAISE EXCEPTION 'Comment is too long'; END IF;
 SELECT * INTO t FROM public.tasks WHERE id=_task_id AND client_id=uid FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'This task is not awaiting your review'; END IF;
 IF _action='dispute' AND t.status='approved' THEN
   IF t.auto_approved_at IS NOT NULL THEN RAISE EXCEPTION 'This work was approved automatically after 24 hours without a review, so it can no longer be disputed'; END IF;
   IF t.delivered_final_at IS NOT NULL THEN RAISE EXCEPTION 'Dispute rights were forfeited when this task was marked as used/delivered final'; END IF;
   IF t.dispute_deadline IS NULL OR now() >= t.dispute_deadline THEN RAISE EXCEPTION 'The dispute window for this task has closed'; END IF;
   IF EXISTS (SELECT 1 FROM public.dispute_resolutions r WHERE r.task_id=t.id) THEN RAISE EXCEPTION 'This task already has a dispute decision'; END IF;
 ELSIF t.status <> 'submitted' THEN RAISE EXCEPTION 'This task is not awaiting your review';
 END IF;
 UPDATE public.tasks SET
  status = CASE WHEN _action='approve' THEN 'approved'::public.task_status WHEN _action='dispute' THEN 'disputed'::public.task_status ELSE 'locked'::public.task_status END,
  revision_note = CASE WHEN back THEN c ELSE NULL END,
  rejected_at = CASE WHEN _action='reject' THEN now() ELSE NULL END,
  lock_expires_at = CASE WHEN back THEN now() + CASE WHEN price < 20 THEN interval '2 hours' ELSE interval '24 hours' END ELSE lock_expires_at END,
  flagged_for_admin = (_action='dispute'),
  dispute_reason = CASE WHEN _action='dispute' THEN c ELSE NULL END,
  dispute_deadline = CASE WHEN _action='approve' THEN now() + public.dispute_window() ELSE dispute_deadline END,
  support_alerted_at = CASE WHEN _action='dispute' THEN now() ELSE support_alerted_at END,
  worker_revision_proposal = NULL, worker_revision_proposed_at = NULL
 WHERE id=t.id RETURNING * INTO result;
 RETURN result;
END; $function$;

CREATE OR REPLACE FUNCTION public.notify_task_collaboration()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $function$
DECLARE rejected boolean;
BEGIN
 -- Shown once per person per task, when client and worker are confirmed to work together.
 IF NEW.status='locked' AND NEW.locked_by IS NOT NULL AND (OLD.status<>'locked' OR OLD.locked_by IS DISTINCT FROM NEW.locked_by) THEN
   INSERT INTO public.worker_notifications(worker_id,task_id,kind,title,body) VALUES
    (NEW.locked_by,NEW.id,'work_started',NEW.title,'Share the project details, links, and files here. We recommend recording any meetings and logging work updates — this can help resolve disputes if one arises.'),
    (NEW.client_id,NEW.id,'work_started',NEW.title,'Share the project details, links, and files here. We recommend recording any meetings and logging work updates — this can help resolve disputes if one arises.')
   ON CONFLICT(worker_id,task_id,kind) DO NOTHING;
 END IF;
 rejected := NEW.rejected_at IS NOT NULL AND NEW.rejected_at IS DISTINCT FROM OLD.rejected_at;
 IF NEW.status='locked' AND NEW.locked_by IS NOT NULL AND NEW.revision_note IS NOT NULL AND (rejected OR NEW.revision_note IS DISTINCT FROM OLD.revision_note) THEN
   INSERT INTO public.worker_notifications(worker_id,task_id,kind,title,body) VALUES
    (NEW.locked_by,NEW.id,CASE WHEN rejected THEN 'work_rejected' ELSE 'revision_requested' END,NEW.title,
     CASE WHEN rejected THEN 'The client rejected the submitted work. Open the task to read the reason, redo the work and submit it again.' ELSE 'The client asked for a revision. Open the task to see what is needed.' END)
   ON CONFLICT(worker_id,task_id,kind) DO UPDATE SET read_at=NULL, cleared_at=NULL, created_at=now(), body=EXCLUDED.body;
 END IF;
 RETURN NEW;
END $function$;

-- A task a worker accepted can no longer be declined (owner's rule, 6 Dec 2026). Declining an agreement before work starts is unchanged.
CREATE OR REPLACE FUNCTION public.worker_decline_task(_task_id uuid)
 RETURNS tasks LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $function$
BEGIN
 RAISE EXCEPTION 'A task you accepted can no longer be declined. Message the client, or raise a dispute if something is wrong.';
END $function$;

-- Review window: silence for this long after a submission approves the work automatically.
CREATE OR REPLACE FUNCTION public.review_window() RETURNS interval LANGUAGE sql IMMUTABLE SET search_path TO '' AS $$ SELECT interval '24 hours' $$;

CREATE OR REPLACE FUNCTION public.auto_approve_overdue_submissions()
 RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $function$
-- Runs when either side (or staff) opens their workspace; no scheduled job. Work submitted before this rule existed is never touched.
DECLARE uid uuid := (select auth.uid()); r record; n integer := 0; staff boolean;
BEGIN
 IF uid IS NULL THEN RETURN 0; END IF;
 staff := public.is_admin();
 FOR r IN SELECT t.id, t.title, t.client_id, t.locked_by FROM public.tasks t
   WHERE t.status='submitted'::public.task_status AND t.locked_by IS NOT NULL
     AND (staff OR t.client_id=uid OR t.locked_by=uid)
     AND (SELECT max(s.submitted_at) FROM public.submissions s WHERE s.task_id=t.id) >= timestamptz '2026-12-05 20:00:00+00'
     AND (SELECT max(s.submitted_at) FROM public.submissions s WHERE s.task_id=t.id) <= now() - public.review_window()
   FOR UPDATE OF t SKIP LOCKED
 LOOP
   BEGIN
     UPDATE public.tasks SET status='approved'::public.task_status, auto_approved_at=now(), delivered_final_at=now(), dispute_deadline=now(),
       revision_note=NULL, worker_revision_proposal=NULL, worker_revision_proposed_at=NULL WHERE id=r.id;
     INSERT INTO public.worker_notifications(worker_id,task_id,kind,title,body) VALUES
      (r.locked_by,r.id,'auto_approved',r.title,'The client did not review your work within 24 hours, so it was approved automatically and your earnings were added to your wallet.'),
      (r.client_id,r.id,'auto_approved',r.title,'You did not review the submitted work within 24 hours, so it was approved automatically and the worker was paid. No further revisions or disputes are possible on this task.')
     ON CONFLICT(worker_id,task_id,kind) DO UPDATE SET read_at=NULL, cleared_at=NULL, created_at=now(), body=EXCLUDED.body;
     n := n + 1;
   EXCEPTION WHEN OTHERS THEN NULL; -- one task that cannot be approved must not block the others
   END;
 END LOOP;
 RETURN n;
END $function$;
REVOKE ALL ON FUNCTION public.auto_approve_overdue_submissions() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.auto_approve_overdue_submissions() TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.request_revision_round(_task_id uuid, _note text)
 RETURNS revision_rounds LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $function$
DECLARE uid uuid := (select auth.uid()); c text := NULLIF(btrim(coalesce(_note,'')),''); t public.tasks; r public.revision_rounds;
BEGIN
 IF uid IS NULL THEN RAISE EXCEPTION 'Sign in first'; END IF;
 IF EXISTS(SELECT 1 FROM public.profiles WHERE user_id=uid AND access_revoked) THEN RAISE EXCEPTION 'This account''s access has been revoked. Contact support.'; END IF;
 IF c IS NULL OR length(c) > 2000 THEN RAISE EXCEPTION 'Explain what needs to change (up to 2000 characters)'; END IF;
 SELECT * INTO t FROM public.tasks WHERE id=_task_id AND client_id=uid FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Task not found'; END IF;
 IF t.status<>'approved' OR t.locked_by IS NULL THEN RAISE EXCEPTION 'A revision round opens once the work has been submitted and approved'; END IF;
 IF t.auto_approved_at IS NOT NULL THEN RAISE EXCEPTION 'This work was approved automatically after 24 hours without a review, so no further revisions are allowed'; END IF;
 IF EXISTS(SELECT 1 FROM public.revision_rounds WHERE task_id=t.id AND status IN ('requested','responded')) THEN RAISE EXCEPTION 'Finish the current revision round before starting another'; END IF;
 INSERT INTO public.revision_rounds(task_id,client_id,worker_id,request_note) VALUES(t.id,t.client_id,t.locked_by,c) RETURNING * INTO r;
 INSERT INTO public.worker_notifications(worker_id,task_id,kind,title,body)
 VALUES(t.locked_by,t.id,'revision_requested',t.title,'The client asked for a revision. Open the Revision Round tab on this task to respond.')
 ON CONFLICT(worker_id,task_id,kind) DO UPDATE SET read_at=NULL, created_at=now(), body=EXCLUDED.body;
 RETURN r;
END $function$;

-- Extra charges: also while the worker is redoing work the client sent back.
CREATE OR REPLACE FUNCTION public.propose_extra_charge(_task_id uuid, _amount numeric, _description text)
 RETURNS task_extra_charges LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $function$
DECLARE t public.tasks; uid uuid := (select auth.uid()); r text; result public.task_extra_charges;
BEGIN
 SELECT * INTO t FROM public.tasks WHERE id=_task_id FOR UPDATE;
 IF NOT FOUND OR uid IS NULL THEN RAISE EXCEPTION 'Task not found'; END IF;
 IF t.locked_by=uid THEN r:='worker'; ELSIF public.is_admin() THEN r:='admin'; ELSE RAISE EXCEPTION 'Only the assigned worker or an admin can propose extra charges'; END IF;
 IF NOT (t.status::text IN ('approved','resolved') OR (t.status::text='locked' AND t.revision_note IS NOT NULL)) THEN RAISE EXCEPTION 'Extra charges apply to completed tasks, or to changes the client asked for after a submission'; END IF;
 IF _amount IS NULL OR _amount <= 0 OR _amount <> round(_amount,2) THEN RAISE EXCEPTION 'Enter a positive USD amount'; END IF;
 IF EXISTS (SELECT 1 FROM public.task_extra_charges WHERE task_id=t.id AND status='pending') THEN RAISE EXCEPTION 'An extra charge is already awaiting the client'; END IF;
 INSERT INTO public.task_extra_charges(task_id,proposed_by,proposer_role,extra_charge_amount,description) VALUES (t.id,uid,r,_amount,btrim(COALESCE(_description,''))) RETURNING * INTO result;
 RETURN result;
END; $function$;

-- A file in the task chat. The file sits under <task_id>/chat/ in submission-files.
CREATE OR REPLACE FUNCTION public.send_task_attachment(_task_id uuid, _path text, _name text, _body text DEFAULT NULL)
 RETURNS task_messages LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $function$
DECLARE t public.tasks; result public.task_messages; sender_name text; flags text[]; nid uuid; uid uuid := (select auth.uid());
  p text := btrim(coalesce(_path,'')); nm text := left(btrim(coalesce(_name,'')), 200); b text := NULLIF(btrim(coalesce(_body,'')),'');
BEGIN
 SELECT * INTO t FROM public.tasks WHERE id=_task_id FOR UPDATE;
 IF NOT FOUND OR uid IS NULL OR (uid<>t.client_id AND uid IS DISTINCT FROM t.locked_by) OR t.locked_by IS NULL OR t.status::text NOT IN ('locked','submitted','approved','disputed','resolved') THEN RAISE EXCEPTION 'Only current task participants can share files'; END IF;
 IF length(p) > 500 OR split_part(p,'/',1) <> _task_id::text OR split_part(p,'/',2) <> 'chat' OR split_part(p,'/',3) = '' THEN RAISE EXCEPTION 'Invalid file'; END IF;
 IF nm = '' THEN nm := 'File'; END IF;
 b := COALESCE(b, 'Shared a file: ' || nm);
 IF length(b) > 5000 THEN RAISE EXCEPTION 'Enter a message up to 5000 characters'; END IF;
 SELECT id INTO nid FROM public.task_negotiations WHERE task_id=t.id AND worker_id=t.locked_by AND status='accepted' ORDER BY started_at DESC LIMIT 1;
 SELECT pr.name INTO sender_name FROM public.profiles pr WHERE pr.user_id=uid;
 flags := public.message_contact_flags(b);
 INSERT INTO public.task_messages(task_id,negotiation_id,sender_id,sender_name,body,contact_flagged,flag_reasons,attachment_path,attachment_name)
 VALUES(t.id,nid,uid,COALESCE(sender_name,'Participant'),b,cardinality(flags)>0,flags,p,nm) RETURNING * INTO result;
 RETURN result;
END; $function$;
REVOKE ALL ON FUNCTION public.send_task_attachment(uuid,text,text,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.send_task_attachment(uuid,text,text,text) TO authenticated, service_role;

-- File evidence on a disputed task. The file sits under <task_id>/evidence/ in submission-files.
CREATE OR REPLACE FUNCTION public.add_dispute_evidence_file(_task_id uuid, _path text, _name text)
 RETURNS dispute_evidence_links LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $function$
DECLARE uid uuid := (select auth.uid()); t public.tasks; r public.dispute_evidence_links; p text := btrim(coalesce(_path,'')); nm text := left(btrim(coalesce(_name,'')), 200);
BEGIN
  SELECT * INTO t FROM public.tasks WHERE id=_task_id;
  IF NOT FOUND OR t.status <> 'disputed' OR uid IS NULL OR (uid <> t.client_id AND uid IS DISTINCT FROM t.locked_by) THEN RAISE EXCEPTION 'Evidence can only be added to your disputed tasks'; END IF;
  IF length(p) > 500 OR split_part(p,'/',1) <> _task_id::text OR split_part(p,'/',2) <> 'evidence' OR split_part(p,'/',3) = '' THEN RAISE EXCEPTION 'Invalid file'; END IF;
  IF (SELECT count(*) FROM public.dispute_evidence_links WHERE task_id=_task_id AND user_id=uid) >= 20 THEN RAISE EXCEPTION 'Evidence limit reached'; END IF;
  IF nm = '' THEN nm := 'File'; END IF;
  INSERT INTO public.dispute_evidence_links (task_id,user_id,party,url,file_path,file_name) VALUES (_task_id, uid, CASE WHEN uid=t.client_id THEN 'client' ELSE 'worker' END, '', p, nm) RETURNING * INTO r;
  RETURN r;
END $function$;
REVOKE ALL ON FUNCTION public.add_dispute_evidence_file(uuid,text,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.add_dispute_evidence_file(uuid,text,text) TO authenticated, service_role;

CREATE POLICY "Task participants upload chat and evidence files" ON storage.objects FOR INSERT TO authenticated
WITH CHECK (bucket_id = 'submission-files' AND (storage.foldername(name))[2] IN ('chat','evidence') AND EXISTS (
  SELECT 1 FROM public.tasks t WHERE t.id::text = (storage.foldername(name))[1]
    AND (t.client_id = (select auth.uid()) OR t.locked_by = (select auth.uid()))
    AND t.locked_by IS NOT NULL AND t.status::text IN ('locked','submitted','approved','disputed','resolved')));

-- The history of one task for the people on it: every submission, every revision or rejection, approval and dispute.
CREATE OR REPLACE FUNCTION public.task_timeline(_task_id uuid)
 RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO '' AS $function$
DECLARE result jsonb;
BEGIN
  IF NOT public.can_read_task_thread(_task_id) THEN RAISE EXCEPTION 'This task''s history is not available to you'; END IF;
  WITH entries AS (
    SELECT t.created_at AS at, 'posted' AS kind, NULL::text AS note FROM public.tasks t WHERE t.id=_task_id
    UNION ALL SELECT a.locked_at, 'assigned', NULL FROM public.task_assignments a WHERE a.task_id=_task_id
    UNION ALL SELECT s.submitted_at, 'submitted', NULL FROM public.submissions s WHERE s.task_id=_task_id
    UNION ALL SELECT e.created_at, CASE WHEN e.task_state->>'rejected_at' IS NOT NULL AND e.task_state->>'rejected_at' IS DISTINCT FROM e.previous_state->>'rejected_at' THEN 'rejected' ELSE 'revision' END, e.task_state->>'revision_note'
      FROM public.task_events e WHERE e.task_id=_task_id AND e.event='changed' AND e.task_state->>'revision_note' IS NOT NULL
        AND (e.task_state->>'revision_note' IS DISTINCT FROM e.previous_state->>'revision_note' OR e.task_state->>'rejected_at' IS DISTINCT FROM e.previous_state->>'rejected_at')
    UNION ALL SELECT r.created_at, 'revision_round', r.request_note FROM public.revision_rounds r WHERE r.task_id=_task_id
    UNION ALL SELECT e.created_at, CASE e.task_state->>'status' WHEN 'approved' THEN CASE WHEN e.task_state->>'auto_approved_at' IS NOT NULL THEN 'auto_approved' ELSE 'approved' END ELSE e.task_state->>'status' END, NULL
      FROM public.task_events e WHERE e.task_id=_task_id AND e.event='changed' AND e.task_state->>'status' IN ('approved','disputed','resolved','cancelled')
        AND e.task_state->>'status' IS DISTINCT FROM e.previous_state->>'status'
  )
  SELECT jsonb_build_object(
    'revision_count', count(*) FILTER (WHERE kind IN ('revision','rejected','revision_round')),
    'submission_count', count(*) FILTER (WHERE kind = 'submitted'),
    'entries', coalesce(jsonb_agg(jsonb_build_object('at', at, 'kind', kind, 'note', note) ORDER BY at), '[]'::jsonb))
  INTO result FROM entries;
  RETURN result;
END $function$;
REVOKE ALL ON FUNCTION public.task_timeline(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.task_timeline(uuid) TO authenticated, service_role;

-- Phases are ticked complete; a link or file is required only for the final phase, which is the delivery.
CREATE OR REPLACE FUNCTION public.submit_milestone(_milestone_id uuid, _note text, _url text, _file_path text DEFAULT NULL::text)
 RETURNS blueprint_milestones LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $function$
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
  IF is_final AND url IS NULL AND file IS NULL THEN RAISE EXCEPTION 'Add a link to your work or upload a file for the final phase'; END IF;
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

CREATE OR REPLACE FUNCTION public.submit_task_work(_task_id uuid, _deliverable_text text, _deliverable_url text, _deliverable_file_path text DEFAULT NULL::text)
 RETURNS submissions LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $function$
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
  IF EXISTS (SELECT 1 FROM public.project_blueprints b JOIN public.blueprint_milestones m ON m.blueprint_id = b.id
             WHERE b.task_id = _task_id AND b.status = 'agreed' AND m.status = 'pending') THEN
    RAISE EXCEPTION 'Tick each phase in the Progress tab first. The final phase sends the whole project for review.';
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
END; $function$;