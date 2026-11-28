CREATE FUNCTION public.dispute_window() RETURNS interval LANGUAGE sql IMMUTABLE SET search_path='' AS $$ SELECT interval '48 hours' $$;
GRANT EXECUTE ON FUNCTION public.dispute_window() TO authenticated, service_role;

ALTER TABLE public.tasks
 ADD COLUMN dispute_deadline timestamptz,
 ADD COLUMN delivered_final_at timestamptz,
 ADD COLUMN worker_revision_proposal text,
 ADD COLUMN worker_revision_proposed_at timestamptz,
 ADD COLUMN support_alerted_at timestamptz;

CREATE TABLE public.task_extra_charges (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 task_id uuid NOT NULL REFERENCES public.tasks(id),
 proposed_by uuid NOT NULL,
 proposer_role text NOT NULL CHECK (proposer_role IN ('worker','admin')),
 extra_charge_amount numeric(10,2) NOT NULL CHECK (extra_charge_amount > 0 AND extra_charge_amount <= 100000),
 description text NOT NULL CHECK (length(btrim(description)) BETWEEN 1 AND 2000),
 status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','declined')),
 created_at timestamptz NOT NULL DEFAULT now(),
 decided_at timestamptz,
 decided_by uuid
);
GRANT SELECT ON public.task_extra_charges TO authenticated;
GRANT ALL ON public.task_extra_charges TO service_role;
ALTER TABLE public.task_extra_charges ENABLE ROW LEVEL SECURITY;
CREATE INDEX task_extra_charges_task_idx ON public.task_extra_charges(task_id, created_at);
CREATE UNIQUE INDEX task_extra_charges_one_pending ON public.task_extra_charges(task_id) WHERE status='pending';
CREATE POLICY "Participants and admins read extra charges" ON public.task_extra_charges FOR SELECT TO authenticated USING (public.can_read_task_thread(task_id));
CREATE TRIGGER preserve_extra_charges_delete BEFORE DELETE ON public.task_extra_charges FOR EACH ROW EXECUTE FUNCTION public.preserve_audit_evidence();
CREATE TRIGGER preserve_extra_charges_truncate BEFORE TRUNCATE ON public.task_extra_charges FOR EACH STATEMENT EXECUTE FUNCTION public.preserve_audit_evidence();

CREATE OR REPLACE FUNCTION public.review_submission(_task_id uuid, _action text, _comment text DEFAULT NULL)
RETURNS public.tasks LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE uid uuid := (SELECT auth.uid()); c text := NULLIF(BTRIM(COALESCE(_comment,'')),''); t public.tasks; result public.tasks;
BEGIN
 IF _action NOT IN ('approve','revision','dispute') THEN RAISE EXCEPTION 'Unknown action'; END IF;
 IF _action='revision' AND c IS NULL THEN RAISE EXCEPTION 'Explain what needs to change'; END IF;
 IF c IS NOT NULL AND length(c) > 2000 THEN RAISE EXCEPTION 'Comment is too long'; END IF;
 SELECT * INTO t FROM public.tasks WHERE id=_task_id AND client_id=uid FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'This task is not awaiting your review'; END IF;
 IF _action='dispute' AND t.status='approved' THEN
   IF t.delivered_final_at IS NOT NULL THEN RAISE EXCEPTION 'Dispute rights were forfeited when this task was marked as used/delivered final'; END IF;
   IF t.dispute_deadline IS NULL OR now() >= t.dispute_deadline THEN RAISE EXCEPTION 'The dispute window for this task has closed'; END IF;
   IF EXISTS (SELECT 1 FROM public.dispute_resolutions r WHERE r.task_id=t.id) THEN RAISE EXCEPTION 'This task already has a dispute decision'; END IF;
 ELSIF t.status <> 'submitted' THEN RAISE EXCEPTION 'This task is not awaiting your review';
 END IF;
 UPDATE public.tasks SET
  status = CASE _action WHEN 'approve' THEN 'approved'::public.task_status WHEN 'dispute' THEN 'disputed'::public.task_status ELSE 'locked'::public.task_status END,
  revision_note = CASE WHEN _action='revision' THEN c ELSE NULL END,
  lock_expires_at = CASE WHEN _action='revision' THEN now() + CASE WHEN price < 20 THEN interval '2 hours' ELSE interval '24 hours' END ELSE lock_expires_at END,
  flagged_for_admin = (_action='dispute'),
  dispute_reason = CASE WHEN _action='dispute' THEN c ELSE NULL END,
  dispute_deadline = CASE WHEN _action='approve' THEN now() + public.dispute_window() ELSE dispute_deadline END,
  support_alerted_at = CASE WHEN _action='dispute' THEN now() ELSE support_alerted_at END,
  worker_revision_proposal = NULL, worker_revision_proposed_at = NULL
 WHERE id=t.id RETURNING * INTO result;
 RETURN result;
END; $$;

CREATE FUNCTION public.mark_task_delivered_final(_task_id uuid) RETURNS public.tasks LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE result public.tasks;
BEGIN
 UPDATE public.tasks SET delivered_final_at = now() WHERE id=_task_id AND client_id=(select auth.uid()) AND status='approved' AND delivered_final_at IS NULL RETURNING * INTO result;
 IF NOT FOUND THEN RAISE EXCEPTION 'Only the client can mark an approved task as final, once'; END IF;
 RETURN result;
END; $$;

CREATE FUNCTION public.propose_revision_round(_task_id uuid, _note text) RETURNS public.tasks LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE result public.tasks; c text := NULLIF(btrim(COALESCE(_note,'')),'');
BEGIN
 IF c IS NULL OR length(c) > 2000 THEN RAISE EXCEPTION 'Describe the proposed changes (up to 2000 characters)'; END IF;
 UPDATE public.tasks SET worker_revision_proposal=c, worker_revision_proposed_at=now()
 WHERE id=_task_id AND locked_by=(select auth.uid()) AND status IN ('locked','submitted') AND worker_revision_proposal IS NULL RETURNING * INTO result;
 IF NOT FOUND THEN RAISE EXCEPTION 'A revision round can only be proposed by the assigned worker before approval, one at a time'; END IF;
 RETURN result;
END; $$;

CREATE FUNCTION public.decide_revision_round(_task_id uuid, _accept boolean) RETURNS public.tasks LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE result public.tasks;
BEGIN
 UPDATE public.tasks SET
  status = CASE WHEN _accept THEN 'locked'::public.task_status ELSE status END,
  revision_note = CASE WHEN _accept THEN worker_revision_proposal ELSE revision_note END,
  lock_expires_at = CASE WHEN _accept THEN now() + CASE WHEN price < 20 THEN interval '2 hours' ELSE interval '24 hours' END ELSE lock_expires_at END,
  worker_revision_proposal=NULL, worker_revision_proposed_at=NULL
 WHERE id=_task_id AND client_id=(select auth.uid()) AND status IN ('locked','submitted') AND worker_revision_proposal IS NOT NULL RETURNING * INTO result;
 IF NOT FOUND THEN RAISE EXCEPTION 'There is no worker proposal awaiting your decision'; END IF;
 RETURN result;
END; $$;

CREATE FUNCTION public.propose_extra_charge(_task_id uuid, _amount numeric, _description text) RETURNS public.task_extra_charges LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE t public.tasks; uid uuid := (select auth.uid()); r text; result public.task_extra_charges;
BEGIN
 SELECT * INTO t FROM public.tasks WHERE id=_task_id FOR UPDATE;
 IF NOT FOUND OR uid IS NULL THEN RAISE EXCEPTION 'Task not found'; END IF;
 IF t.locked_by=uid THEN r:='worker'; ELSIF public.is_admin() THEN r:='admin'; ELSE RAISE EXCEPTION 'Only the assigned worker or an admin can propose extra charges'; END IF;
 IF t.status NOT IN ('approved','resolved') THEN RAISE EXCEPTION 'Extra charges apply only to completed tasks'; END IF;
 IF _amount IS NULL OR _amount <= 0 OR _amount <> round(_amount,2) THEN RAISE EXCEPTION 'Enter a positive USD amount'; END IF;
 IF EXISTS (SELECT 1 FROM public.task_extra_charges WHERE task_id=t.id AND status='pending') THEN RAISE EXCEPTION 'An extra charge is already awaiting the client'; END IF;
 INSERT INTO public.task_extra_charges(task_id,proposed_by,proposer_role,extra_charge_amount,description) VALUES (t.id,uid,r,_amount,btrim(COALESCE(_description,''))) RETURNING * INTO result;
 RETURN result;
END; $$;

CREATE FUNCTION public.decide_extra_charge(_charge_id uuid, _approve boolean) RETURNS public.task_extra_charges LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE result public.task_extra_charges;
BEGIN
 UPDATE public.task_extra_charges e SET status = CASE WHEN _approve THEN 'approved' ELSE 'declined' END, decided_at=now(), decided_by=(select auth.uid())
 FROM public.tasks t WHERE e.id=_charge_id AND t.id=e.task_id AND t.client_id=(select auth.uid()) AND e.status='pending' RETURNING e.* INTO result;
 IF result.id IS NULL THEN RAISE EXCEPTION 'Only the client can decide a pending extra charge'; END IF;
 RETURN result;
END; $$;

CREATE OR REPLACE FUNCTION public.send_negotiation_message(_negotiation_id uuid,_body text) RETURNS public.task_messages LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE t public.tasks; n public.task_negotiations; result public.task_messages; sender_name text; flags text[]; uid uuid:=(select auth.uid());
BEGIN
 SELECT t0.* INTO t FROM public.tasks t0 JOIN public.task_negotiations n0 ON n0.task_id=t0.id WHERE n0.id=_negotiation_id FOR UPDATE OF t0;
 SELECT * INTO n FROM public.task_negotiations WHERE id=_negotiation_id;
 IF uid IS NULL OR n.id IS NULL OR (uid<>n.worker_id AND uid<>n.client_id) THEN RAISE EXCEPTION 'Only negotiation participants can message'; END IF;
 IF NOT ((n.status='active' AND t.active_negotiation_id=n.id AND t.status='open' AND now()<n.expires_at) OR (n.status='accepted' AND t.locked_by=n.worker_id AND t.status::text IN ('locked','submitted','approved','disputed','resolved'))) THEN RAISE EXCEPTION 'This conversation is closed or waiting for the client decision'; END IF;
 IF _body IS NULL OR length(btrim(_body)) NOT BETWEEN 1 AND 5000 THEN RAISE EXCEPTION 'Enter a message up to 5000 characters'; END IF;
 SELECT p.name INTO sender_name FROM public.profiles p WHERE p.user_id=uid;
 flags:=public.message_contact_flags(btrim(_body));
 INSERT INTO public.task_messages(task_id,negotiation_id,sender_id,sender_name,body,contact_flagged,flag_reasons) VALUES(t.id,n.id,uid,COALESCE(sender_name,'Participant'),btrim(_body),cardinality(flags)>0,flags) RETURNING * INTO result;
 RETURN result;
END; $$;

CREATE OR REPLACE FUNCTION public.send_task_message(_task_id uuid,_body text) RETURNS public.task_messages LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE t public.tasks; result public.task_messages; sender_name text; flags text[]; nid uuid; uid uuid := (select auth.uid()); admin_sender boolean := false;
BEGIN
 SELECT * INTO t FROM public.tasks WHERE id=_task_id FOR UPDATE;
 IF NOT FOUND OR uid IS NULL THEN RAISE EXCEPTION 'Only current task participants can message'; END IF;
 IF uid<>t.client_id AND uid IS DISTINCT FROM t.locked_by THEN
   IF t.status='disputed' AND public.is_admin() THEN admin_sender := true;
   ELSE RAISE EXCEPTION 'Only current task participants can message'; END IF;
 ELSIF t.locked_by IS NULL OR t.status::text NOT IN ('locked','submitted','approved','disputed','resolved') THEN RAISE EXCEPTION 'Only current task participants can message'; END IF;
 SELECT id INTO nid FROM public.task_negotiations WHERE task_id=t.id AND worker_id=t.locked_by AND status='accepted' ORDER BY started_at DESC LIMIT 1;
 IF nid IS NOT NULL AND NOT admin_sender THEN RETURN public.send_negotiation_message(nid,_body); END IF;
 IF _body IS NULL OR length(btrim(_body)) NOT BETWEEN 1 AND 5000 THEN RAISE EXCEPTION 'Enter a message up to 5000 characters'; END IF;
 SELECT p.name INTO sender_name FROM public.profiles p WHERE p.user_id=uid;
 flags:=public.message_contact_flags(btrim(_body));
 INSERT INTO public.task_messages(task_id,negotiation_id,sender_id,sender_name,body,contact_flagged,flag_reasons) VALUES(t.id,nid,uid,CASE WHEN admin_sender THEN COALESCE(sender_name,'Support')||' (Support)' ELSE COALESCE(sender_name,'Participant') END,btrim(_body),cardinality(flags)>0,flags) RETURNING * INTO result;
 RETURN result;
END; $$;

REVOKE EXECUTE ON FUNCTION public.mark_task_delivered_final(uuid), public.propose_revision_round(uuid,text), public.decide_revision_round(uuid,boolean), public.propose_extra_charge(uuid,numeric,text), public.decide_extra_charge(uuid,boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.mark_task_delivered_final(uuid), public.propose_revision_round(uuid,text), public.decide_revision_round(uuid,boolean), public.propose_extra_charge(uuid,numeric,text), public.decide_extra_charge(uuid,boolean) TO authenticated, service_role;