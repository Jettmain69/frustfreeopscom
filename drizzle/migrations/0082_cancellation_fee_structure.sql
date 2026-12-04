ALTER TABLE public.tasks ADD COLUMN IF NOT EXISTS cancellation_fee_rate numeric, ADD COLUMN IF NOT EXISTS cancellation_worker_amount numeric;

CREATE OR REPLACE FUNCTION public.cancellation_fee_rate(_assigned_at timestamptz, _deadline timestamptz, _at timestamptz)
RETURNS numeric LANGUAGE sql IMMUTABLE SET search_path TO '' AS $$
 SELECT CASE
  WHEN _assigned_at IS NULL OR _deadline IS NULL OR _deadline <= _assigned_at OR _at >= _deadline THEN 0.05
  WHEN extract(epoch FROM (_at - _assigned_at)) / extract(epoch FROM (_deadline - _assigned_at)) < 1.0/3 THEN 0.03
  WHEN extract(epoch FROM (_at - _assigned_at)) / extract(epoch FROM (_deadline - _assigned_at)) < 2.0/3 THEN 0.04
  ELSE 0.05 END
$$;

CREATE OR REPLACE FUNCTION public.cancellation_terms_internal(_task_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO '' AS $$
DECLARE t public.tasks; base numeric; gross numeric := 0; rate numeric := 0; fee numeric := 0; wfee numeric := 0; bid uuid;
BEGIN
 SELECT * INTO t FROM public.tasks WHERE id=_task_id;
 IF NOT FOUND THEN RETURN jsonb_build_object('allowed',false,'reason','Task not found'); END IF;
 base := coalesce(t.finalized_price,t.approved_price,t.price);
 IF t.paid_at IS NULL THEN
  IF t.status='payment_due' AND t.locked_by IS NULL THEN
   RETURN jsonb_build_object('allowed',true,'stage','unpaid','base',base,'rate',0,'fee',0,'worker_pay',0,'worker_fee',0,'refund',0);
  END IF;
  RETURN jsonb_build_object('allowed',false,'reason','Task must be funded');
 END IF;
 IF t.status IN ('open','agreement_pending') THEN
  RETURN jsonb_build_object('allowed',true,'stage','before_assignment','base',base,'rate',0,'fee',0,'worker_pay',0,'worker_fee',0,'refund',base);
 END IF;
 IF t.status='submitted' THEN
  RETURN jsonb_build_object('allowed',false,'reason','Your worker has delivered the work. Approve it, ask for a revision or raise a dispute instead of cancelling.');
 END IF;
 IF t.status<>'locked' OR t.locked_by IS NULL THEN
  RETURN jsonb_build_object('allowed',false,'reason','This task can no longer be cancelled');
 END IF;
 SELECT id INTO bid FROM public.project_blueprints WHERE task_id=t.id AND status='agreed' AND worker_id=t.locked_by ORDER BY version DESC LIMIT 1;
 IF bid IS NOT NULL THEN
  IF EXISTS(SELECT 1 FROM public.blueprint_milestones WHERE blueprint_id=bid AND status='submitted') THEN
   RETURN jsonb_build_object('allowed',false,'reason','Review the milestone your worker submitted before cancelling.');
  END IF;
  SELECT coalesce(sum(allocation_cents),0)/100.0 INTO gross FROM public.blueprint_milestones WHERE blueprint_id=bid AND status='verified';
 END IF;
 gross := least(round(gross,2), base);
 IF gross >= base THEN
  RETURN jsonb_build_object('allowed',false,'reason','Every milestone is already completed. Review the final work instead of cancelling.');
 END IF;
 rate := CASE WHEN t.project_protection THEN 0 ELSE public.cancellation_fee_rate(t.locked_at, t.deadline, now()) END;
 fee := least(round(base*rate,2), base-gross);
 IF base-gross-fee <= 0 THEN
  RETURN jsonb_build_object('allowed',false,'reason','Nothing would be left to refund. Review the final work instead of cancelling.');
 END IF;
 wfee := CASE WHEN gross>0 THEN least(public.task_marketplace_fee(gross), gross) ELSE 0 END;
 RETURN jsonb_build_object('allowed',true,'stage','after_assignment','base',base,'rate',rate,'fee',fee,'worker_pay',gross,'worker_fee',wfee,'refund',base-gross-fee,'protected',coalesce(t.project_protection,false));
END $$;
REVOKE EXECUTE ON FUNCTION public.cancellation_terms_internal(uuid) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.cancellation_terms_internal(uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.task_cancellation_quote(_task_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO '' AS $$
BEGIN
 IF (select auth.uid()) IS NULL OR NOT EXISTS(SELECT 1 FROM public.tasks WHERE id=_task_id AND client_id=(select auth.uid())) THEN RAISE EXCEPTION 'Task not found'; END IF;
 RETURN public.cancellation_terms_internal(_task_id);
END $$;
REVOKE EXECUTE ON FUNCTION public.task_cancellation_quote(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.task_cancellation_quote(uuid) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.client_cancel_task(_task_id uuid)
RETURNS public.tasks LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE uid uuid := (select auth.uid()); t public.tasks; q jsonb; payment text; refund numeric; gross numeric; wfee numeric; fee numeric; worker uuid;
BEGIN
 SELECT * INTO t FROM public.tasks WHERE id=_task_id FOR UPDATE;
 IF NOT FOUND OR t.client_id IS DISTINCT FROM uid THEN RAISE EXCEPTION 'Task not found'; END IF;
 IF t.status='cancelled' AND EXISTS(SELECT 1 FROM public.task_refunds WHERE task_id=t.id) THEN RETURN t; END IF;
 q := public.cancellation_terms_internal(t.id);
 IF NOT (q->>'allowed')::boolean THEN RAISE EXCEPTION '%', q->>'reason'; END IF;
 -- A task the client has not paid for is not live yet: withdraw it at no charge, nothing to refund.
 IF q->>'stage'='unpaid' THEN
  UPDATE public.tasks SET status='cancelled',cancelled_at=now(),active_negotiation_id=NULL,cancellation_fee=0,refund_amount=0 WHERE id=t.id RETURNING * INTO t;
  RETURN t;
 END IF;
 payment := substring(t.payment_reference FROM '^whop:(pay_[A-Za-z0-9]+)$');
 IF payment IS NULL THEN RAISE EXCEPTION 'A confirmed Whop payment reference is required for an automatic refund'; END IF;
 refund := (q->>'refund')::numeric; gross := (q->>'worker_pay')::numeric; wfee := (q->>'worker_fee')::numeric; fee := (q->>'fee')::numeric;
 worker := t.locked_by;
 -- Everyone who was interested, in agreement or assigned hears that the task is gone.
 INSERT INTO public.worker_notifications(worker_id,task_id,kind,title,body)
 SELECT w.worker_id, t.id, 'task_cancelled', t.title, 'The client cancelled this task. No further action is needed.'
 FROM (SELECT worker_id FROM public.task_negotiations WHERE task_id=t.id AND status='active'
       UNION SELECT worker_id FROM public.task_agreements WHERE task_id=t.id AND status='pending') w
 WHERE w.worker_id IS DISTINCT FROM worker
 ON CONFLICT(worker_id,task_id,kind) DO UPDATE SET read_at=NULL, created_at=now(), body=EXCLUDED.body;
 UPDATE public.task_negotiations SET status='declined', decided_at=now() WHERE task_id=t.id AND status='active';
 UPDATE public.task_agreements SET status='declined', declined_by=uid, decided_at=now() WHERE task_id=t.id AND status='pending';
 IF worker IS NOT NULL AND gross > 0 THEN
  UPDATE public.profiles SET wallet_balance=wallet_balance+(gross-wfee) WHERE user_id=worker;
  IF NOT FOUND THEN RAISE EXCEPTION 'Worker profile not found'; END IF;
  INSERT INTO public.earnings_ledger(worker_id,task_id,amount,type,gross_amount,commission_amount,client_fee_amount,client_total_amount)
  VALUES(worker,t.id,gross-wfee,'credit',gross,wfee,coalesce(t.platform_fee,0),gross+coalesce(t.platform_fee,0));
 END IF;
 INSERT INTO public.task_refunds(task_id,client_id,payment_id,amount) VALUES(t.id,t.client_id,payment,refund);
 UPDATE public.tasks SET status='cancelled',cancelled_at=now(),active_negotiation_id=NULL,cancellation_fee=fee,cancellation_fee_rate=(q->>'rate')::numeric,
  cancellation_worker_amount=gross,refund_amount=refund,refund_status='pending',lock_expires_at=NULL WHERE id=t.id RETURNING * INTO t;
 IF worker IS NOT NULL THEN
  INSERT INTO public.worker_notifications(worker_id,task_id,kind,title,body)
  VALUES(worker,t.id,'task_cancelled',t.title,
   CASE WHEN gross>0 THEN 'The client cancelled this task. Stop work. $'||to_char(gross-wfee,'FM999990.00')||' for your completed milestones has been added to your wallet.'
        ELSE 'The client cancelled this task. Stop work; no milestones were completed, so nothing is owed.' END)
  ON CONFLICT(worker_id,task_id,kind) DO UPDATE SET read_at=NULL, created_at=now(), body=EXCLUDED.body;
 END IF;
 RETURN t;
END $$;