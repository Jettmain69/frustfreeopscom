CREATE TABLE public.task_negotiations (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 task_id uuid NOT NULL REFERENCES public.tasks(id),
 worker_id uuid NOT NULL REFERENCES public.profiles(user_id),
 client_id uuid NOT NULL REFERENCES public.profiles(user_id),
 status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','accepted','declined')),
 started_at timestamptz NOT NULL DEFAULT now(),
 expires_at timestamptz NOT NULL DEFAULT (now() + interval '5 minutes'),
 decided_at timestamptz
);
GRANT SELECT ON public.task_negotiations TO authenticated;
GRANT ALL ON public.task_negotiations TO service_role;
ALTER TABLE public.task_negotiations ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Negotiation participants and admins read" ON public.task_negotiations FOR SELECT TO authenticated USING (worker_id=(select auth.uid()) OR client_id=(select auth.uid()) OR (select public.is_admin()));
CREATE UNIQUE INDEX task_negotiations_one_active ON public.task_negotiations(task_id) WHERE status='active';
CREATE INDEX task_negotiations_worker_idx ON public.task_negotiations(worker_id,started_at DESC);
CREATE INDEX task_negotiations_client_idx ON public.task_negotiations(client_id,started_at DESC);
CREATE INDEX task_negotiations_task_idx ON public.task_negotiations(task_id,started_at DESC);
ALTER TABLE public.tasks ADD COLUMN active_negotiation_id uuid REFERENCES public.task_negotiations(id);
CREATE INDEX tasks_active_negotiation_idx ON public.tasks(active_negotiation_id);
ALTER TABLE public.task_messages ADD COLUMN negotiation_id uuid REFERENCES public.task_negotiations(id);
CREATE INDEX task_messages_negotiation_idx ON public.task_messages(negotiation_id,created_at);
CREATE TRIGGER preserve_negotiations_delete BEFORE DELETE ON public.task_negotiations FOR EACH ROW EXECUTE FUNCTION public.preserve_audit_evidence();
CREATE TRIGGER preserve_negotiations_truncate BEFORE TRUNCATE ON public.task_negotiations FOR EACH STATEMENT EXECUTE FUNCTION public.preserve_audit_evidence();
CREATE FUNCTION public.can_read_negotiation(_id uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT (select auth.uid()) IS NOT NULL AND EXISTS(SELECT 1 FROM public.task_negotiations n WHERE n.id=_id AND (n.worker_id=(select auth.uid()) OR n.client_id=(select auth.uid()) OR (select public.is_admin())));
$$;
DROP POLICY "Participants and admins read task messages" ON public.task_messages;
CREATE POLICY "Participants and admins read task messages" ON public.task_messages FOR SELECT TO authenticated USING (CASE WHEN negotiation_id IS NULL THEN public.can_read_task_thread(task_id) ELSE public.can_read_negotiation(negotiation_id) END);
CREATE FUNCTION public.start_task_negotiation(_task_id uuid) RETURNS public.task_negotiations LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE t public.tasks; n public.task_negotiations; uid uuid := (select auth.uid());
BEGIN
 IF uid IS NULL OR NOT EXISTS(SELECT 1 FROM public.user_roles WHERE user_id=uid AND role='worker') THEN RAISE EXCEPTION 'Only workers can express interest'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.profiles WHERE user_id=uid AND whop_account_id IS NOT NULL AND whop_verification_status='approved') THEN RAISE EXCEPTION 'Complete payout verification before accepting tasks'; END IF;
 PERFORM public.release_expired_locks();
 SELECT * INTO t FROM public.tasks WHERE id=_task_id FOR UPDATE;
 IF NOT FOUND OR t.status<>'open' OR t.active_negotiation_id IS NOT NULL THEN RAISE EXCEPTION 'This task is already in negotiation or unavailable'; END IF;
 IF t.client_id=uid THEN RAISE EXCEPTION 'You cannot negotiate your own task'; END IF;
 IF t.deadline IS NOT NULL AND t.deadline<=now() THEN RAISE EXCEPTION 'The task deadline has passed'; END IF;
 IF EXISTS(SELECT 1 FROM public.task_negotiations WHERE task_id=_task_id AND worker_id=uid AND status='declined') THEN RAISE EXCEPTION 'The client has declined your interest in this task'; END IF;
 INSERT INTO public.task_negotiations(task_id,worker_id,client_id) VALUES(t.id,uid,t.client_id) RETURNING * INTO n;
 UPDATE public.tasks SET active_negotiation_id=n.id WHERE id=t.id;
 RETURN n;
END; $$;
CREATE FUNCTION public.decide_task_negotiation(_negotiation_id uuid,_accept boolean) RETURNS public.tasks LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE t public.tasks; n public.task_negotiations;
BEGIN
 SELECT t0.* INTO t FROM public.tasks t0 JOIN public.task_negotiations n0 ON n0.task_id=t0.id WHERE n0.id=_negotiation_id FOR UPDATE OF t0;
 IF NOT FOUND OR (select auth.uid()) IS NULL OR t.client_id<>(select auth.uid()) OR NOT EXISTS(SELECT 1 FROM public.user_roles WHERE user_id=(select auth.uid()) AND role='client') THEN RAISE EXCEPTION 'Only the task client can decide'; END IF;
 SELECT * INTO n FROM public.task_negotiations WHERE id=_negotiation_id FOR UPDATE;
 IF n.status<>'active' OR t.active_negotiation_id IS DISTINCT FROM n.id OR t.status<>'open' THEN RAISE EXCEPTION 'This negotiation is no longer active'; END IF;
 IF _accept IS NULL THEN RAISE EXCEPTION 'Choose accept or decline'; END IF;
 IF _accept THEN
  IF NOT EXISTS(SELECT 1 FROM public.profiles p JOIN public.user_roles r ON r.user_id=p.user_id WHERE p.user_id=n.worker_id AND p.whop_account_id IS NOT NULL AND p.whop_verification_status='approved' AND r.role='worker') THEN RAISE EXCEPTION 'Worker payout verification is required'; END IF;
  IF t.deadline IS NOT NULL AND t.deadline<=now() THEN RAISE EXCEPTION 'The task deadline has passed; decline this worker'; END IF;
 END IF;
 UPDATE public.task_negotiations SET status=CASE WHEN _accept THEN 'accepted' ELSE 'declined' END,decided_at=now() WHERE id=n.id;
 UPDATE public.tasks SET active_negotiation_id=NULL,
 status=CASE WHEN _accept THEN 'locked'::public.task_status ELSE 'open'::public.task_status END,
 locked_by=CASE WHEN _accept THEN n.worker_id ELSE NULL END,
 locked_at=CASE WHEN _accept THEN now() ELSE NULL END,
 lock_expires_at=CASE WHEN _accept THEN now()+CASE WHEN price<20 THEN interval '2 hours' ELSE interval '24 hours' END ELSE NULL END
 WHERE id=t.id RETURNING * INTO t;
 RETURN t;
END; $$;
CREATE FUNCTION public.negotiation_conversations() RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF (select auth.uid()) IS NULL THEN RAISE EXCEPTION 'Sign in first'; END IF;
 RETURN COALESCE((SELECT jsonb_agg(to_jsonb(n)||jsonb_build_object('title',t.title,'description',t.description,'deadline',t.deadline,'price',t.price,'task_status',t.status,'locked_by',t.locked_by,'worker_name',p.name) ORDER BY n.started_at DESC) FROM public.task_negotiations n JOIN public.tasks t ON t.id=n.task_id JOIN public.profiles p ON p.user_id=n.worker_id WHERE n.worker_id=(select auth.uid()) OR n.client_id=(select auth.uid())),'[]'::jsonb);
END; $$;
CREATE FUNCTION public.send_negotiation_message(_negotiation_id uuid,_body text) RETURNS public.task_messages LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE t public.tasks; n public.task_negotiations; result public.task_messages; sender_name text; flags text[]; uid uuid:=(select auth.uid());
BEGIN
 SELECT t0.* INTO t FROM public.tasks t0 JOIN public.task_negotiations n0 ON n0.task_id=t0.id WHERE n0.id=_negotiation_id FOR UPDATE OF t0;
 SELECT * INTO n FROM public.task_negotiations WHERE id=_negotiation_id;
 IF uid IS NULL OR n.id IS NULL OR (uid<>n.worker_id AND uid<>n.client_id) THEN RAISE EXCEPTION 'Only negotiation participants can message'; END IF;
 IF NOT ((n.status='active' AND t.active_negotiation_id=n.id AND t.status='open' AND now()<n.expires_at) OR (n.status='accepted' AND t.locked_by=n.worker_id AND t.status::text IN ('locked','submitted','approved','disputed'))) THEN RAISE EXCEPTION 'This conversation is closed or waiting for the client decision'; END IF;
 IF _body IS NULL OR length(btrim(_body)) NOT BETWEEN 1 AND 5000 THEN RAISE EXCEPTION 'Enter a message up to 5000 characters'; END IF;
 SELECT p.name INTO sender_name FROM public.profiles p WHERE p.user_id=uid;
 flags:=public.message_contact_flags(btrim(_body));
 INSERT INTO public.task_messages(task_id,negotiation_id,sender_id,sender_name,body,contact_flagged,flag_reasons) VALUES(t.id,n.id,uid,COALESCE(sender_name,'Participant'),btrim(_body),cardinality(flags)>0,flags) RETURNING * INTO result;
 RETURN result;
END; $$;
CREATE OR REPLACE FUNCTION public.send_task_message(_task_id uuid,_body text) RETURNS public.task_messages LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE t public.tasks; result public.task_messages; sender_name text; flags text[]; nid uuid;
BEGIN
 SELECT * INTO t FROM public.tasks WHERE id=_task_id FOR UPDATE;
 IF NOT FOUND OR (select auth.uid()) IS NULL OR t.locked_by IS NULL OR t.status::text NOT IN ('locked','submitted','approved','disputed') OR ((select auth.uid())<>t.client_id AND (select auth.uid())<>t.locked_by) THEN RAISE EXCEPTION 'Only current task participants can message'; END IF;
 SELECT id INTO nid FROM public.task_negotiations WHERE task_id=t.id AND worker_id=t.locked_by AND status='accepted' ORDER BY started_at DESC LIMIT 1;
 IF nid IS NOT NULL THEN RETURN public.send_negotiation_message(nid,_body); END IF;
 IF _body IS NULL OR length(btrim(_body)) NOT BETWEEN 1 AND 5000 THEN RAISE EXCEPTION 'Enter a message up to 5000 characters'; END IF;
 SELECT p.name INTO sender_name FROM public.profiles p WHERE p.user_id=(select auth.uid());
 flags:=public.message_contact_flags(btrim(_body));
 INSERT INTO public.task_messages(task_id,sender_id,sender_name,body,contact_flagged,flag_reasons) VALUES(t.id,(select auth.uid()),COALESCE(sender_name,'Participant'),btrim(_body),cardinality(flags)>0,flags) RETURNING * INTO result;
 RETURN result;
END; $$;
CREATE OR REPLACE FUNCTION public.lock_task(_task_id uuid) RETURNS public.tasks LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 RAISE EXCEPTION 'Standard tasks require client acceptance through negotiation';
END; $$;
REVOKE EXECUTE ON FUNCTION public.can_read_negotiation(uuid),public.start_task_negotiation(uuid),public.decide_task_negotiation(uuid,boolean),public.negotiation_conversations(),public.send_negotiation_message(uuid,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.can_read_negotiation(uuid),public.start_task_negotiation(uuid),public.decide_task_negotiation(uuid,boolean),public.negotiation_conversations(),public.send_negotiation_message(uuid,text) TO authenticated,service_role;