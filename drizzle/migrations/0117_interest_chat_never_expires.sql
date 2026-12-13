CREATE OR REPLACE FUNCTION public.send_negotiation_message(_negotiation_id uuid, _body text)
 RETURNS public.task_messages
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE t public.tasks; n public.task_negotiations; result public.task_messages; sender_name text; flags text[]; uid uuid:=(select auth.uid());
BEGIN
 SELECT t0.* INTO t FROM public.tasks t0 JOIN public.task_negotiations n0 ON n0.task_id=t0.id WHERE n0.id=_negotiation_id FOR UPDATE OF t0;
 SELECT * INTO n FROM public.task_negotiations WHERE id=_negotiation_id;
 IF uid IS NULL OR n.id IS NULL OR (uid<>n.worker_id AND uid<>n.client_id) THEN RAISE EXCEPTION 'Only negotiation participants can message'; END IF;
 -- Interest never expires: the chat stays open until the client decides or the task leaves open.
 IF NOT ((n.status='active' AND t.status='open') OR (n.status='accepted' AND t.locked_by=n.worker_id AND t.status::text IN ('locked','submitted','approved','disputed','resolved'))) THEN RAISE EXCEPTION 'This conversation is closed or waiting for the client decision'; END IF;
 IF _body IS NULL OR length(btrim(_body)) NOT BETWEEN 1 AND 5000 THEN RAISE EXCEPTION 'Enter a message up to 5000 characters'; END IF;
 SELECT p.name INTO sender_name FROM public.profiles p WHERE p.user_id=uid;
 flags:=public.message_contact_flags(btrim(_body));
 INSERT INTO public.task_messages(task_id,negotiation_id,sender_id,sender_name,body,contact_flagged,flag_reasons) VALUES(t.id,n.id,uid,COALESCE(sender_name,'Participant'),btrim(_body),cardinality(flags)>0,flags) RETURNING * INTO result;
 RETURN result;
END; $function$;