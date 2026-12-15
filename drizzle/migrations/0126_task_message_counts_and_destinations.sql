CREATE TABLE public.task_message_reads (user_id uuid NOT NULL, message_id uuid NOT NULL REFERENCES public.task_messages(id), read_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(user_id,message_id));
CREATE INDEX task_message_reads_message_idx ON public.task_message_reads(message_id);
GRANT SELECT ON public.task_message_reads TO authenticated;
GRANT ALL ON public.task_message_reads TO service_role;
ALTER TABLE public.task_message_reads ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Members read own task receipts" ON public.task_message_reads FOR SELECT TO authenticated USING(user_id=(SELECT auth.uid()));
ALTER TABLE public.worker_notifications ADD COLUMN negotiation_id uuid REFERENCES public.task_negotiations(id);
CREATE INDEX worker_notifications_negotiation_idx ON public.worker_notifications(negotiation_id);
UPDATE public.worker_notifications n SET negotiation_id=(SELECT m.negotiation_id FROM public.task_messages m LEFT JOIN public.task_negotiations q ON q.id=m.negotiation_id WHERE m.task_id=n.task_id AND m.sender_id<>n.worker_id AND (m.negotiation_id IS NULL OR n.worker_id IN(q.client_id,q.worker_id)) ORDER BY m.created_at DESC,m.id DESC LIMIT 1) WHERE n.kind='new_message';
CREATE OR REPLACE FUNCTION public.notify_task_message() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE t public.tasks; w uuid;
BEGIN
 SELECT * INTO t FROM public.tasks WHERE id=NEW.task_id;
 IF NOT FOUND THEN RETURN NEW; END IF;
 IF NEW.negotiation_id IS NOT NULL THEN SELECT n.worker_id INTO w FROM public.task_negotiations n WHERE n.id=NEW.negotiation_id; END IF;
 w:=COALESCE(w,t.locked_by);
 INSERT INTO public.worker_notifications(worker_id,task_id,kind,title,body,negotiation_id)
 SELECT DISTINCT who,t.id,'new_message',t.title,NEW.sender_name || ' sent you a message. Open the task chat to read and reply.',NEW.negotiation_id
 FROM unnest(ARRAY[t.client_id,w]) AS who WHERE who IS NOT NULL AND who<>NEW.sender_id
 ON CONFLICT(worker_id,task_id,kind) DO UPDATE SET read_at=NULL,created_at=now(),title=EXCLUDED.title,body=EXCLUDED.body,negotiation_id=EXCLUDED.negotiation_id;
 RETURN NEW;
END $$;
CREATE FUNCTION public.task_message_unread() RETURNS TABLE(task_id uuid,negotiation_id uuid,unread bigint) LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT m.task_id,m.negotiation_id,count(*) FROM public.task_messages m
 WHERE (SELECT auth.uid()) IS NOT NULL AND m.sender_id<>(SELECT auth.uid())
 AND CASE WHEN m.negotiation_id IS NULL THEN public.can_read_task_thread(m.task_id) ELSE public.can_read_negotiation(m.negotiation_id) END
 AND NOT EXISTS(SELECT 1 FROM public.task_message_reads r WHERE r.user_id=(SELECT auth.uid()) AND r.message_id=m.id)
 GROUP BY m.task_id,m.negotiation_id;
$$;
CREATE FUNCTION public.mark_task_messages_read(_message_ids uuid[]) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE uid uuid:=(SELECT auth.uid());
BEGIN
 IF uid IS NULL THEN RAISE EXCEPTION 'Sign in first'; END IF;
 IF cardinality(_message_ids)>500 THEN RAISE EXCEPTION 'Read up to 500 messages at a time'; END IF;
 INSERT INTO public.task_message_reads(user_id,message_id)
 SELECT uid,m.id FROM public.task_messages m WHERE m.id=ANY(_message_ids) AND m.sender_id<>uid
 AND CASE WHEN m.negotiation_id IS NULL THEN public.can_read_task_thread(m.task_id) ELSE public.can_read_negotiation(m.negotiation_id) END
 ON CONFLICT DO NOTHING;
 UPDATE public.worker_notifications n SET read_at=COALESCE(n.read_at,now())
 WHERE n.worker_id=uid AND n.kind='new_message' AND n.task_id IN(SELECT m.task_id FROM public.task_messages m WHERE m.id=ANY(_message_ids))
 AND NOT EXISTS(SELECT 1 FROM public.task_message_unread() u WHERE u.task_id=n.task_id);
END $$;
REVOKE ALL ON FUNCTION public.task_message_unread(),public.mark_task_messages_read(uuid[]) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.task_message_unread(),public.mark_task_messages_read(uuid[]) TO authenticated,service_role;
CREATE FUNCTION public.ring_task_message_reads() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE uid uuid;
BEGIN
 FOR uid IN SELECT DISTINCT user_id FROM new_reads LOOP
  BEGIN PERFORM realtime.send('{}'::jsonb,'ring','user:'||uid::text,true); EXCEPTION WHEN OTHERS THEN NULL; END;
 END LOOP;
 RETURN NULL;
END $$;
CREATE TRIGGER task_message_reads_ring AFTER INSERT ON public.task_message_reads REFERENCING NEW TABLE AS new_reads FOR EACH STATEMENT EXECUTE FUNCTION public.ring_task_message_reads();