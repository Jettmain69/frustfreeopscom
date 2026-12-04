CREATE INDEX IF NOT EXISTS task_reopen_post_idx ON public.task_reopen_requests(post_id);
CREATE INDEX IF NOT EXISTS task_reopen_new_task_idx ON public.task_reopen_requests(new_task_id);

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
 -- No worker is assigned yet: free, and the platform fee paid at posting comes back too.
 IF t.status IN ('open','agreement_pending') THEN
  RETURN jsonb_build_object('allowed',true,'stage','before_assignment','base',base,'rate',0,'fee',0,'worker_pay',0,'worker_fee',0,
   'platform_fee_refund',coalesce(t.platform_fee,0),'refund',base+coalesce(t.platform_fee,0));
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