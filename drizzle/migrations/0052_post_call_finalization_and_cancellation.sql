DO $$ DECLARE n text; BEGIN
 SELECT conname INTO n FROM pg_constraint WHERE conrelid='public.worker_notifications'::regclass AND contype='c' AND pg_get_constraintdef(oid) LIKE '%premium_match%';
 IF n IS NOT NULL THEN EXECUTE format('ALTER TABLE public.worker_notifications DROP CONSTRAINT %I', n); END IF;
END $$;
ALTER TABLE public.worker_notifications ADD CONSTRAINT worker_notifications_kind_check CHECK (kind = ANY (ARRAY['premium_match','premium_selected','direct_selected','deadline_half','deadline_24h','deadline_2h','call_booked','budget_proposed','agreement_ready','task_cancelled','not_a_fit']));

CREATE OR REPLACE FUNCTION public.confirm_task_budget(_proposal_id uuid) RETURNS public.tasks LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE uid uuid := (select auth.uid()); p public.task_budget_proposals; t public.tasks;
BEGIN
 SELECT * INTO p FROM public.task_budget_proposals WHERE id=_proposal_id;
 IF NOT FOUND OR uid IS NULL OR uid NOT IN (p.client_id,p.worker_id) THEN RAISE EXCEPTION 'Proposal not found'; END IF;
 IF uid=p.proposed_by THEN RAISE EXCEPTION 'The other party must confirm your proposal'; END IF;
 SELECT * INTO t FROM public.tasks WHERE id=p.task_id FOR UPDATE;
 SELECT * INTO p FROM public.task_budget_proposals WHERE id=_proposal_id FOR UPDATE;
 IF p.status<>'pending' OR t.status<>'scheduling_open' THEN RAISE EXCEPTION 'This proposal is no longer pending'; END IF;
 UPDATE public.task_budget_proposals SET status='confirmed',decided_at=now() WHERE id=p.id;
 UPDATE public.scheduled_calls SET status='completed' WHERE id=p.call_id;
 UPDATE public.tasks SET status='price_finalized',finalized_price=p.amount,approved_price=p.amount,price=p.amount,platform_fee=public.task_marketplace_fee(p.amount),protection_fee=public.task_protection_fee(p.amount,t.project_protection) WHERE id=t.id RETURNING * INTO t;
 RETURN t;
END $$;

CREATE OR REPLACE FUNCTION public.set_task_protection(_task_id uuid, _protect boolean) RETURNS public.tasks LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE t public.tasks;
BEGIN
 SELECT * INTO t FROM public.tasks WHERE id=_task_id FOR UPDATE;
 IF NOT FOUND OR t.client_id IS DISTINCT FROM (select auth.uid()) THEN RAISE EXCEPTION 'Task not found'; END IF;
 IF t.status NOT IN ('price_finalized','payment_due') OR t.paid_at IS NOT NULL THEN RAISE EXCEPTION 'Protection can only be changed before payment'; END IF;
 UPDATE public.tasks SET project_protection=coalesce(_protect,false),protection_fee=public.task_protection_fee(t.approved_price,coalesce(_protect,false)) WHERE id=t.id RETURNING * INTO t;
 RETURN t;
END $$;

CREATE OR REPLACE FUNCTION public.reject_call_worker(_call_id uuid) RETURNS public.scheduled_calls LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE c public.scheduled_calls; t public.tasks;
BEGIN
 SELECT * INTO c FROM public.scheduled_calls WHERE id=_call_id;
 IF NOT FOUND OR c.client_id IS DISTINCT FROM (select auth.uid()) THEN RAISE EXCEPTION 'Call not found'; END IF;
 SELECT * INTO t FROM public.tasks WHERE id=c.task_id FOR UPDATE;
 SELECT * INTO c FROM public.scheduled_calls WHERE id=_call_id FOR UPDATE;
 IF c.status<>'booked' OR t.status<>'scheduling_open' THEN RAISE EXCEPTION 'This call can no longer be closed'; END IF;
 IF c.scheduled_at>now() THEN RAISE EXCEPTION 'You can do this after the call time'; END IF;
 UPDATE public.scheduled_calls SET status='cancelled' WHERE id=c.id RETURNING * INTO c;
 UPDATE public.task_budget_proposals SET status='superseded',decided_at=now() WHERE call_id=c.id AND status='pending';
 INSERT INTO public.worker_notifications(worker_id,task_id,kind,title,body) VALUES(c.worker_id,t.id,'not_a_fit',t.title,'The client decided to look for another worker for this task. Thanks for your time on the call.') ON CONFLICT(worker_id,task_id,kind) DO NOTHING;
 RETURN c;
END $$;

CREATE OR REPLACE FUNCTION public.client_cancel_finalized_task(_task_id uuid) RETURNS public.tasks LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE t public.tasks; c public.scheduled_calls;
BEGIN
 SELECT * INTO t FROM public.tasks WHERE id=_task_id FOR UPDATE;
 IF NOT FOUND OR t.client_id IS DISTINCT FROM (select auth.uid()) THEN RAISE EXCEPTION 'Task not found'; END IF;
 IF t.status<>'price_finalized' OR t.paid_at IS NOT NULL THEN RAISE EXCEPTION 'Only finalized, unpaid tasks can be cancelled here'; END IF;
 UPDATE public.tasks SET status='cancelled_fee_charged',cancelled_at=now(),cancellation_fee=round(t.finalized_price*0.05,2),refund_amount=0 WHERE id=t.id RETURNING * INTO t;
 SELECT * INTO c FROM public.scheduled_calls WHERE task_id=t.id AND status='completed' ORDER BY created_at DESC LIMIT 1;
 IF FOUND THEN INSERT INTO public.worker_notifications(worker_id,task_id,kind,title,body) VALUES(c.worker_id,t.id,'task_cancelled',t.title,'The client cancelled this task after the price was finalized.') ON CONFLICT(worker_id,task_id,kind) DO NOTHING; END IF;
 RETURN t;
END $$;

CREATE OR REPLACE FUNCTION public.client_cancel_task(_task_id uuid) RETURNS public.tasks LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE t public.tasks; base numeric; fee numeric;
BEGIN
 SELECT * INTO t FROM public.tasks WHERE id=_task_id FOR UPDATE;
 IF NOT FOUND OR t.client_id IS DISTINCT FROM (select auth.uid()) THEN RAISE EXCEPTION 'Task not found'; END IF;
 base := coalesce(t.approved_price,t.price);
 IF t.status='locked' AND t.project_protection AND t.paid_at IS NOT NULL THEN
  UPDATE public.tasks SET status='cancelled',cancelled_at=now(),cancellation_fee=0,refund_amount=base,lock_expires_at=NULL WHERE id=t.id RETURNING * INTO t;
  IF t.locked_by IS NOT NULL THEN INSERT INTO public.worker_notifications(worker_id,task_id,kind,title,body) VALUES(t.locked_by,t.id,'task_cancelled',t.title,'The client cancelled this protected task. You no longer need to work on it.') ON CONFLICT(worker_id,task_id,kind) DO NOTHING; END IF;
  RETURN t;
 END IF;
 IF t.status<>'open' OR t.paid_at IS NULL OR t.locked_by IS NOT NULL OR t.active_negotiation_id IS NOT NULL THEN RAISE EXCEPTION 'Tasks can only be cancelled while funded and before a worker is assigned'; END IF;
 fee := CASE WHEN t.project_protection THEN 0 ELSE round(base*0.05,2) END;
 UPDATE public.tasks SET status='cancelled',cancelled_at=now(),cancellation_fee=fee,refund_amount=base-fee WHERE id=t.id RETURNING * INTO t;
 RETURN t;
END $$;

CREATE OR REPLACE FUNCTION public.confirm_task_payment_internal(_task_id uuid, _amount numeric, _reference text, _actor uuid) RETURNS public.tasks LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE t public.tasks; result public.tasks; c public.scheduled_calls;
BEGIN
 SELECT * INTO t FROM public.tasks WHERE id=_task_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Task not found'; END IF;
 IF t.status NOT IN ('payment_due','price_finalized') THEN
   IF t.paid_at IS NOT NULL THEN RETURN t; END IF;
   RAISE EXCEPTION 'This task is not awaiting payment';
 END IF;
 IF _amount IS NOT NULL AND _amount < t.approved_price + coalesce(t.platform_fee,0) + coalesce(t.protection_fee,0) THEN RAISE EXCEPTION 'Paid amount is less than the amount owed'; END IF;
 UPDATE public.tasks SET status='open', paid_at=now(), payment_reference=_reference, payment_confirmed_by=_actor WHERE id=t.id RETURNING * INTO result;
 SELECT * INTO c FROM public.scheduled_calls WHERE task_id=t.id AND status='completed' ORDER BY created_at DESC LIMIT 1;
 IF FOUND THEN
   PERFORM public.create_task_agreement_internal(t.id, c.worker_id, 'scheduled');
   SELECT * INTO result FROM public.tasks WHERE id=t.id;
 END IF;
 RETURN result;
END $$;

REVOKE EXECUTE ON FUNCTION public.set_task_protection(uuid,boolean), public.reject_call_worker(uuid), public.client_cancel_finalized_task(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.set_task_protection(uuid,boolean), public.reject_call_worker(uuid), public.client_cancel_finalized_task(uuid) TO authenticated;