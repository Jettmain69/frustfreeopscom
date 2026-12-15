CREATE OR REPLACE FUNCTION public.client_cancel_finalized_task(_task_id uuid)
 RETURNS tasks
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE t public.tasks; c public.scheduled_calls;
BEGIN
 SELECT * INTO t FROM public.tasks WHERE id=_task_id FOR UPDATE;
 IF NOT FOUND OR t.client_id IS DISTINCT FROM (select auth.uid()) THEN RAISE EXCEPTION 'Task not found'; END IF;
 IF t.status<>'price_finalized' OR t.paid_at IS NOT NULL THEN RAISE EXCEPTION 'Only finalised, unpaid tasks can be cancelled here'; END IF;
 UPDATE public.tasks SET status='cancelled_fee_charged',cancelled_at=now(),cancellation_fee=round(t.finalized_price*0.05,2),refund_amount=0 WHERE id=t.id RETURNING * INTO t;
 SELECT * INTO c FROM public.scheduled_calls WHERE task_id=t.id AND status='completed' ORDER BY created_at DESC LIMIT 1;
 IF FOUND THEN INSERT INTO public.worker_notifications(worker_id,task_id,kind,title,body) VALUES(c.worker_id,t.id,'task_cancelled',t.title,'The client cancelled this task after the price was finalised.') ON CONFLICT(worker_id,task_id,kind) DO NOTHING; END IF;
 RETURN t;
END $function$
;

CREATE OR REPLACE FUNCTION public.propose_task_budget(_call_id uuid, _amount numeric)
 RETURNS task_budget_proposals
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE uid uuid := (select auth.uid()); c public.scheduled_calls; t public.tasks; p public.task_budget_proposals;
BEGIN
 IF NOT public.feature_enabled('high_value_tasks_enabled') THEN RAISE EXCEPTION 'High-value scheduled projects are launching soon. Standard tasks are live now.'; END IF;
 SELECT * INTO c FROM public.scheduled_calls WHERE id=_call_id;
 IF NOT FOUND OR uid IS NULL OR uid NOT IN (c.client_id,c.worker_id) THEN RAISE EXCEPTION 'Call not found'; END IF;
 SELECT * INTO t FROM public.tasks WHERE id=c.task_id FOR UPDATE;
 IF t.status<>'scheduling_open' OR c.status<>'booked' THEN RAISE EXCEPTION 'The budget is no longer open for proposals'; END IF;
 IF c.scheduled_at>now() THEN RAISE EXCEPTION 'You can finalise the budget after the call time'; END IF;
 IF _amount IS NULL OR _amount::text IN ('NaN','Infinity','-Infinity') OR _amount<=0 OR _amount<>round(_amount,2) THEN RAISE EXCEPTION 'Enter a positive USD amount with no more than two decimals'; END IF;
 UPDATE public.task_budget_proposals SET status='superseded',decided_at=now() WHERE call_id=c.id AND status='pending';
 INSERT INTO public.task_budget_proposals(task_id,call_id,client_id,worker_id,proposed_by,amount) VALUES(t.id,c.id,c.client_id,c.worker_id,uid,_amount) RETURNING * INTO p;
 INSERT INTO public.worker_notifications(worker_id,task_id,kind,title,body) VALUES(CASE WHEN uid=c.client_id THEN c.worker_id ELSE c.client_id END,t.id,'budget_proposed',t.title,'A final budget was proposed. Review and confirm it on the task.')
 ON CONFLICT(worker_id,task_id,kind) DO UPDATE SET read_at=NULL, created_at=now();
 RETURN p;
END $function$
;

CREATE OR REPLACE FUNCTION public.set_favorite_worker(_worker_id uuid, _favorite boolean)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE uid uuid := (SELECT auth.uid());
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Sign in required'; END IF;
  IF NOT EXISTS(SELECT 1 FROM public.user_roles WHERE user_id=uid AND role='client') THEN RAISE EXCEPTION 'Only clients can save favourite workers'; END IF;
  IF EXISTS(SELECT 1 FROM public.profiles WHERE user_id=uid AND access_revoked) THEN RAISE EXCEPTION 'This account''s access has been revoked. Contact support.'; END IF;
  IF _worker_id IS NULL OR _worker_id=uid THEN RAISE EXCEPTION 'You cannot save yourself as a favourite'; END IF;
  IF NOT coalesce(_favorite,false) THEN
    DELETE FROM public.favorite_workers WHERE client_id=uid AND worker_id=_worker_id;
    RETURN false;
  END IF;
  IF public.current_plan() IS DISTINCT FROM 'pro' THEN RAISE EXCEPTION 'Favourites are part of Client Pro'; END IF;
  IF NOT EXISTS(SELECT 1 FROM public.user_roles WHERE user_id=_worker_id AND role='worker') THEN RAISE EXCEPTION 'Worker not found'; END IF;
  INSERT INTO public.favorite_workers(client_id,worker_id) VALUES(uid,_worker_id) ON CONFLICT DO NOTHING;
  RETURN true;
END $function$
;