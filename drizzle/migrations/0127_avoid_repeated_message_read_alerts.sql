CREATE OR REPLACE FUNCTION public.mark_task_messages_read(_message_ids uuid[]) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE uid uuid:=(SELECT auth.uid());
BEGIN
 IF uid IS NULL THEN RAISE EXCEPTION 'Sign in first'; END IF;
 IF cardinality(_message_ids)>500 THEN RAISE EXCEPTION 'Read up to 500 messages at a time'; END IF;
 INSERT INTO public.task_message_reads(user_id,message_id)
 SELECT uid,m.id FROM public.task_messages m WHERE m.id=ANY(_message_ids) AND m.sender_id<>uid
 AND CASE WHEN m.negotiation_id IS NULL THEN public.can_read_task_thread(m.task_id) ELSE public.can_read_negotiation(m.negotiation_id) END
 ON CONFLICT DO NOTHING;
 UPDATE public.worker_notifications n SET read_at=now()
 WHERE n.worker_id=uid AND n.kind='new_message' AND n.read_at IS NULL AND n.task_id IN(SELECT m.task_id FROM public.task_messages m WHERE m.id=ANY(_message_ids))
 AND NOT EXISTS(SELECT 1 FROM public.task_message_unread() u WHERE u.task_id=n.task_id);
END $$;