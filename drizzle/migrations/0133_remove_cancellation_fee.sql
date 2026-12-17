-- The owner removed the cancellation fee (17 Dec 2026): after assignment the client pays only for completed milestones.
CREATE OR REPLACE FUNCTION public.cancellation_fee_rate(_assigned_at timestamptz, _deadline timestamptz, _at timestamptz)
RETURNS numeric LANGUAGE sql IMMUTABLE SET search_path TO '' AS $$ SELECT 0::numeric $$;
COMMENT ON FUNCTION public.cancellation_fee_rate(timestamptz, timestamptz, timestamptz) IS 'DEPRECATED: the cancellation fee was removed; always 0 and no longer read by cancellation_terms_internal.';

CREATE OR REPLACE FUNCTION public.cancellation_terms_internal(_task_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO '' AS $function$
DECLARE t public.tasks; base numeric; gross numeric := 0; wfee numeric := 0; bid uuid;
BEGIN
 SELECT * INTO t FROM public.tasks WHERE id=_task_id;
 IF NOT FOUND THEN RETURN jsonb_build_object('allowed',false,'reason','Task not found'); END IF;
 base := coalesce(t.finalized_price,t.approved_price,t.price);
 IF t.paid_at IS NULL THEN
  IF (t.status='payment_due' OR (t.pricing_type='hourly' AND t.status='open')) AND t.locked_by IS NULL THEN
   RETURN jsonb_build_object('allowed',true,'stage','unpaid','base',base,'rate',0,'fee',0,'worker_pay',0,'worker_fee',0,'refund',0);
  END IF;
  RETURN jsonb_build_object('allowed',false,'reason',CASE WHEN t.pricing_type='hourly' THEN 'An hourly task with a worker assigned cannot be cancelled. Approve the hours or raise a dispute.' ELSE 'Task must be funded' END);
 END IF;
 -- No worker is assigned yet: the platform fee paid at posting comes back too.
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
 -- No cancellation fee: the client pays only for the milestones the worker completed.
 wfee := CASE WHEN gross>0 THEN least(public.task_marketplace_fee(gross), gross) ELSE 0 END;
 RETURN jsonb_build_object('allowed',true,'stage','after_assignment','base',base,'rate',0,'fee',0,'worker_pay',gross,'worker_fee',wfee,'refund',base-gross);
END $function$;