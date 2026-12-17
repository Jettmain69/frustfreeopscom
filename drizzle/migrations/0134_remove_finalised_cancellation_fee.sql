-- The owner removed every cancellation fee (17 Dec 2026): a finalised, unpaid task now cancels free.
CREATE OR REPLACE FUNCTION public.client_cancel_finalized_task(_task_id uuid)
RETURNS public.tasks LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $function$
DECLARE t public.tasks; c public.scheduled_calls;
BEGIN
 SELECT * INTO t FROM public.tasks WHERE id=_task_id FOR UPDATE;
 IF NOT FOUND OR t.client_id IS DISTINCT FROM (select auth.uid()) THEN RAISE EXCEPTION 'Task not found'; END IF;
 IF t.status<>'price_finalized' OR t.paid_at IS NOT NULL THEN RAISE EXCEPTION 'Only finalised, unpaid tasks can be cancelled here'; END IF;
 UPDATE public.tasks SET status='cancelled',cancelled_at=now(),cancellation_fee=0,refund_amount=0 WHERE id=t.id RETURNING * INTO t;
 SELECT * INTO c FROM public.scheduled_calls WHERE task_id=t.id AND status='completed' ORDER BY created_at DESC LIMIT 1;
 IF FOUND THEN INSERT INTO public.worker_notifications(worker_id,task_id,kind,title,body) VALUES(c.worker_id,t.id,'task_cancelled',t.title,'The client cancelled this task after the price was finalised.') ON CONFLICT(worker_id,task_id,kind) DO NOTHING; END IF;
 RETURN t;
END $function$;