CREATE TABLE public.task_assignments (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), task_id uuid NOT NULL REFERENCES public.tasks(id), worker_id uuid NOT NULL, locked_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.task_assignments TO authenticated;
GRANT ALL ON public.task_assignments TO service_role;
ALTER TABLE public.task_assignments ENABLE ROW LEVEL SECURITY;
CREATE INDEX task_assignments_worker_task_idx ON public.task_assignments(worker_id, task_id);
CREATE INDEX task_assignments_task_idx ON public.task_assignments(task_id);
INSERT INTO public.task_assignments(task_id, worker_id, locked_at) SELECT id, locked_by, COALESCE(locked_at, created_at) FROM public.tasks WHERE locked_by IS NOT NULL;
CREATE POLICY "Workers read own assignments" ON public.task_assignments FOR SELECT TO authenticated USING(worker_id = (select auth.uid()));

CREATE FUNCTION public.can_read_task_thread(_task_id uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO '' AS $$
 SELECT (select auth.uid()) IS NOT NULL AND ((select public.is_admin()) OR EXISTS(SELECT 1 FROM public.tasks t WHERE t.id = _task_id AND t.client_id = (select auth.uid())) OR EXISTS(SELECT 1 FROM public.task_assignments a WHERE a.task_id = _task_id AND a.worker_id = (select auth.uid())));
$$;
REVOKE EXECUTE ON FUNCTION public.can_read_task_thread(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.can_read_task_thread(uuid) TO authenticated, service_role;

CREATE TABLE public.task_messages (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), task_id uuid NOT NULL REFERENCES public.tasks(id), sender_id uuid NOT NULL, sender_name text NOT NULL, body text NOT NULL, created_at timestamptz NOT NULL DEFAULT now(), CHECK(length(btrim(body)) BETWEEN 1 AND 5000)
);
GRANT SELECT ON public.task_messages TO authenticated;
GRANT ALL ON public.task_messages TO service_role;
ALTER TABLE public.task_messages ENABLE ROW LEVEL SECURITY;
CREATE INDEX task_messages_task_time_idx ON public.task_messages(task_id, created_at, id);
CREATE INDEX task_messages_sender_idx ON public.task_messages(sender_id);
CREATE POLICY "Participants and admins read task messages" ON public.task_messages FOR SELECT TO authenticated USING(public.can_read_task_thread(task_id));

CREATE TABLE public.dispute_resolutions (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), task_id uuid NOT NULL UNIQUE REFERENCES public.tasks(id), action text NOT NULL CHECK(action IN ('release','refund','split')), worker_amount numeric(10,2) NOT NULL CHECK(worker_amount >= 0), client_amount numeric(10,2) NOT NULL CHECK(client_amount >= 0), admin_id uuid NOT NULL, admin_email text NOT NULL, admin_name text NOT NULL, note text, payment_state text NOT NULL DEFAULT 'recorded_not_transferred' CHECK(payment_state = 'recorded_not_transferred'), created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.dispute_resolutions TO authenticated;
GRANT ALL ON public.dispute_resolutions TO service_role;
ALTER TABLE public.dispute_resolutions ENABLE ROW LEVEL SECURITY;
CREATE INDEX dispute_resolutions_admin_idx ON public.dispute_resolutions(admin_id);
CREATE INDEX dispute_resolutions_created_idx ON public.dispute_resolutions(created_at DESC);
CREATE POLICY "Participants and admins read resolutions" ON public.dispute_resolutions FOR SELECT TO authenticated USING(public.can_read_task_thread(task_id));

CREATE TABLE public.task_events (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), task_id uuid NOT NULL REFERENCES public.tasks(id), actor_id uuid, actor_email text, event text NOT NULL, previous_state jsonb, task_state jsonb NOT NULL, created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.task_events TO authenticated;
GRANT ALL ON public.task_events TO service_role;
ALTER TABLE public.task_events ENABLE ROW LEVEL SECURITY;
CREATE INDEX task_events_task_time_idx ON public.task_events(task_id, created_at, id);
CREATE INDEX task_events_actor_idx ON public.task_events(actor_id);
CREATE POLICY "Admins read task events" ON public.task_events FOR SELECT TO authenticated USING((select public.is_admin()));
INSERT INTO public.task_events(task_id, event, task_state) SELECT id, 'existing_task_snapshot', to_jsonb(t) FROM public.tasks t;

CREATE FUNCTION public.preserve_audit_evidence() RETURNS trigger LANGUAGE plpgsql SET search_path TO '' AS $$
BEGIN RAISE EXCEPTION 'Permanent audit records cannot be changed or deleted'; END; $$;
CREATE TRIGGER preserve_tasks BEFORE DELETE ON public.tasks FOR EACH ROW EXECUTE FUNCTION public.preserve_audit_evidence();
CREATE TRIGGER preserve_tasks_truncate BEFORE TRUNCATE ON public.tasks FOR EACH STATEMENT EXECUTE FUNCTION public.preserve_audit_evidence();
CREATE TRIGGER preserve_messages BEFORE UPDATE OR DELETE ON public.task_messages FOR EACH ROW EXECUTE FUNCTION public.preserve_audit_evidence();
CREATE TRIGGER preserve_messages_truncate BEFORE TRUNCATE ON public.task_messages FOR EACH STATEMENT EXECUTE FUNCTION public.preserve_audit_evidence();
CREATE TRIGGER preserve_resolutions BEFORE UPDATE OR DELETE ON public.dispute_resolutions FOR EACH ROW EXECUTE FUNCTION public.preserve_audit_evidence();
CREATE TRIGGER preserve_resolutions_truncate BEFORE TRUNCATE ON public.dispute_resolutions FOR EACH STATEMENT EXECUTE FUNCTION public.preserve_audit_evidence();
CREATE TRIGGER preserve_events BEFORE UPDATE OR DELETE ON public.task_events FOR EACH ROW EXECUTE FUNCTION public.preserve_audit_evidence();
CREATE TRIGGER preserve_events_truncate BEFORE TRUNCATE ON public.task_events FOR EACH STATEMENT EXECUTE FUNCTION public.preserve_audit_evidence();
CREATE TRIGGER preserve_assignments BEFORE UPDATE OR DELETE ON public.task_assignments FOR EACH ROW EXECUTE FUNCTION public.preserve_audit_evidence();
CREATE TRIGGER preserve_assignments_truncate BEFORE TRUNCATE ON public.task_assignments FOR EACH STATEMENT EXECUTE FUNCTION public.preserve_audit_evidence();
CREATE TRIGGER preserve_submissions BEFORE UPDATE OR DELETE ON public.submissions FOR EACH ROW EXECUTE FUNCTION public.preserve_audit_evidence();
CREATE TRIGGER preserve_submissions_truncate BEFORE TRUNCATE ON public.submissions FOR EACH STATEMENT EXECUTE FUNCTION public.preserve_audit_evidence();
CREATE TRIGGER preserve_ratings BEFORE UPDATE OR DELETE ON public.ratings FOR EACH ROW EXECUTE FUNCTION public.preserve_audit_evidence();
CREATE TRIGGER preserve_ratings_truncate BEFORE TRUNCATE ON public.ratings FOR EACH STATEMENT EXECUTE FUNCTION public.preserve_audit_evidence();

CREATE FUNCTION public.record_task_event() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
BEGIN
 IF TG_OP = 'UPDATE' AND to_jsonb(NEW) = to_jsonb(OLD) THEN RETURN NEW; END IF;
 INSERT INTO public.task_events(task_id, actor_id, actor_email, event, previous_state, task_state) VALUES(NEW.id, (select auth.uid()), (select auth.jwt())->>'email', CASE WHEN TG_OP = 'INSERT' THEN 'created' ELSE 'changed' END, CASE WHEN TG_OP = 'UPDATE' THEN to_jsonb(OLD) ELSE NULL END, to_jsonb(NEW));
 IF NEW.locked_by IS NOT NULL AND (TG_OP = 'INSERT' OR NEW.locked_by IS DISTINCT FROM OLD.locked_by) THEN
 INSERT INTO public.task_assignments(task_id, worker_id, locked_at) VALUES(NEW.id, NEW.locked_by, COALESCE(NEW.locked_at, now()));
 END IF;
 RETURN NEW;
END; $$;
CREATE TRIGGER record_task_changes AFTER INSERT OR UPDATE ON public.tasks FOR EACH ROW EXECUTE FUNCTION public.record_task_event();
REVOKE EXECUTE ON FUNCTION public.record_task_event() FROM public, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.preserve_audit_evidence() FROM public, anon, authenticated;

CREATE FUNCTION public.send_task_message(_task_id uuid, _body text) RETURNS public.task_messages LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE t public.tasks; result public.task_messages; sender_name text;
BEGIN
 SELECT * INTO t FROM public.tasks WHERE id = _task_id FOR UPDATE;
 IF NOT FOUND OR (select auth.uid()) IS NULL OR t.locked_by IS NULL OR t.status::text NOT IN ('locked','submitted','approved','disputed') OR ((select auth.uid()) <> t.client_id AND (select auth.uid()) <> t.locked_by) THEN RAISE EXCEPTION 'Only current task participants can message after locking and before resolution'; END IF;
 IF _body IS NULL OR length(btrim(_body)) NOT BETWEEN 1 AND 5000 THEN RAISE EXCEPTION 'Enter a message up to 5000 characters'; END IF;
 SELECT p.name INTO sender_name FROM public.profiles p WHERE p.user_id = (select auth.uid());
 INSERT INTO public.task_messages(task_id, sender_id, sender_name, body) VALUES(_task_id, (select auth.uid()), COALESCE(sender_name, 'Participant'), btrim(_body)) RETURNING * INTO result;
 RETURN result;
END; $$;
REVOKE EXECUTE ON FUNCTION public.send_task_message(uuid, text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.send_task_message(uuid, text) TO authenticated, service_role;

CREATE FUNCTION public.task_conversations() RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO '' AS $$
BEGIN
 IF (select auth.uid()) IS NULL THEN RAISE EXCEPTION 'Sign in first'; END IF;
 RETURN COALESCE((SELECT jsonb_agg(jsonb_build_object('id',t.id,'title',t.title,'status',t.status,'locked_by',t.locked_by,'client_id',t.client_id) ORDER BY t.created_at DESC) FROM public.tasks t WHERE (t.client_id = (select auth.uid()) AND EXISTS(SELECT 1 FROM public.task_assignments a WHERE a.task_id = t.id)) OR EXISTS(SELECT 1 FROM public.task_assignments a WHERE a.task_id=t.id AND a.worker_id=(select auth.uid()))), '[]'::jsonb);
END; $$;
REVOKE EXECUTE ON FUNCTION public.task_conversations() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.task_conversations() TO authenticated, service_role;

CREATE FUNCTION public.admin_resolve_dispute(_task_id uuid, _action text, _worker_amount numeric DEFAULT NULL, _client_amount numeric DEFAULT NULL, _note text DEFAULT NULL) RETURNS public.dispute_resolutions LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE t public.tasks; w numeric; c numeric; result public.dispute_resolutions;
BEGIN
 IF (select auth.uid()) IS NULL OR NOT (select public.is_admin()) THEN RAISE EXCEPTION 'Admins only'; END IF;
 SELECT * INTO t FROM public.tasks WHERE id = _task_id FOR UPDATE;
 IF NOT FOUND OR t.status <> 'disputed'::public.task_status THEN RAISE EXCEPTION 'This task is not an unresolved dispute'; END IF;
 IF _action = 'release' THEN w := t.price; c := 0;
 ELSIF _action = 'refund' THEN w := 0; c := t.price;
 ELSIF _action = 'split' THEN w := _worker_amount; c := _client_amount;
 ELSE RAISE EXCEPTION 'Choose release, refund or split'; END IF;
 IF w IS NULL OR c IS NULL OR w::text IN ('NaN','Infinity','-Infinity') OR c::text IN ('NaN','Infinity','-Infinity') OR w < 0 OR c < 0 OR w <> round(w,2) OR c <> round(c,2) OR w+c <> t.price THEN RAISE EXCEPTION 'Amounts must be nonnegative cents and total the task price'; END IF;
 IF length(COALESCE(_note,'')) > 2000 THEN RAISE EXCEPTION 'Note is too long'; END IF;
 INSERT INTO public.dispute_resolutions(task_id,action,worker_amount,client_amount,admin_id,admin_email,admin_name,note) VALUES(t.id,_action,w,c,(select auth.uid()),(select auth.jwt())->>'email',COALESCE((SELECT name FROM public.profiles WHERE user_id=(select auth.uid())),'Admin'),NULLIF(btrim(_note),'')) RETURNING * INTO result;
 UPDATE public.tasks SET status='resolved'::public.task_status, flagged_for_admin=false WHERE id=t.id;
 RETURN result;
END; $$;
REVOKE EXECUTE ON FUNCTION public.admin_resolve_dispute(uuid,text,numeric,numeric,text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.admin_resolve_dispute(uuid,text,numeric,numeric,text) TO authenticated, service_role;

CREATE INDEX tasks_status_created_idx ON public.tasks(status, created_at DESC);
CREATE FUNCTION public.admin_task_list(_status text DEFAULT NULL, _from date DEFAULT NULL, _to date DEFAULT NULL, _page integer DEFAULT 0) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO '' AS $$
DECLARE result jsonb; total bigint;
BEGIN
 IF NOT (select public.is_admin()) THEN RAISE EXCEPTION 'Admins only'; END IF;
 IF _page IS NULL OR _page < 0 THEN RAISE EXCEPTION 'Invalid page'; END IF;
 IF _from IS NOT NULL AND _to IS NOT NULL AND _from > _to THEN RAISE EXCEPTION 'Start date must precede end date'; END IF;
 SELECT count(*) INTO total FROM public.tasks t WHERE (_status IS NULL OR t.status::text=_status) AND (_from IS NULL OR t.created_at >= (_from::timestamp AT TIME ZONE 'UTC')) AND (_to IS NULL OR t.created_at < ((_to+1)::timestamp AT TIME ZONE 'UTC'));
 SELECT COALESCE(jsonb_agg(to_jsonb(rows) ORDER BY rows.created_at DESC, rows.id), '[]'::jsonb) INTO result FROM (SELECT t.*, c.name AS client_name, c.email AS client_email, w.name AS worker_name, w.email AS worker_email FROM public.tasks t LEFT JOIN public.profiles c ON c.user_id=t.client_id LEFT JOIN public.profiles w ON w.user_id=t.locked_by WHERE (_status IS NULL OR t.status::text=_status) AND (_from IS NULL OR t.created_at >= (_from::timestamp AT TIME ZONE 'UTC')) AND (_to IS NULL OR t.created_at < ((_to+1)::timestamp AT TIME ZONE 'UTC')) ORDER BY t.created_at DESC,t.id LIMIT 25 OFFSET (_page::bigint*25)) rows;
 RETURN jsonb_build_object('tasks',result,'total',total);
END; $$;
REVOKE EXECUTE ON FUNCTION public.admin_task_list(text,date,date,integer) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.admin_task_list(text,date,date,integer) TO authenticated, service_role;

CREATE FUNCTION public.admin_task_detail(_task_id uuid) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO '' AS $$
BEGIN
 IF NOT (select public.is_admin()) THEN RAISE EXCEPTION 'Admins only'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.tasks WHERE id=_task_id) THEN RAISE EXCEPTION 'Task not found'; END IF;
 RETURN jsonb_build_object(
 'submissions', COALESCE((SELECT jsonb_agg(to_jsonb(s) || jsonb_build_object('worker_name',p.name) ORDER BY s.submitted_at,s.id) FROM public.submissions s LEFT JOIN public.profiles p ON p.user_id=s.worker_id WHERE s.task_id=_task_id),'[]'::jsonb),
 'messages', COALESCE((SELECT jsonb_agg(to_jsonb(m) ORDER BY m.created_at,m.id) FROM public.task_messages m WHERE m.task_id=_task_id),'[]'::jsonb),
 'resolution', (SELECT to_jsonb(r) FROM public.dispute_resolutions r WHERE r.task_id=_task_id),
 'events', COALESCE((SELECT jsonb_agg(to_jsonb(e) ORDER BY e.created_at,e.id) FROM public.task_events e WHERE e.task_id=_task_id),'[]'::jsonb));
END; $$;
REVOKE EXECUTE ON FUNCTION public.admin_task_detail(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.admin_task_detail(uuid) TO authenticated, service_role;

DROP POLICY "Task participants read submission files" ON storage.objects;
CREATE POLICY "Task participants read submission files" ON storage.objects FOR SELECT TO authenticated USING(bucket_id='submission-files' AND ((select public.is_admin()) OR EXISTS(SELECT 1 FROM public.tasks t WHERE t.id::text=(storage.foldername(name))[1] AND (t.locked_by=(select auth.uid()) OR t.client_id=(select auth.uid())))));
