-- Project Protection is retired (owner, 6 Dec 2026): never switched on again, never charged.
CREATE OR REPLACE FUNCTION public.task_protection_fee(_price numeric, _protected boolean)
RETURNS numeric LANGUAGE sql IMMUTABLE SET search_path TO '' AS $$ SELECT 0::numeric $$;

CREATE OR REPLACE FUNCTION public.set_task_protection(_task_id uuid, _protect boolean)
RETURNS public.tasks LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
BEGIN
 RAISE EXCEPTION 'Project Protection is no longer offered.';
END $$;

-- One guard for every write path: unpaid tasks can never carry protection; paid history is kept as recorded.
CREATE OR REPLACE FUNCTION public.retire_project_protection()
RETURNS trigger LANGUAGE plpgsql SET search_path TO '' AS $$
BEGIN
 IF TG_OP = 'UPDATE' AND OLD.paid_at IS NOT NULL THEN
  NEW.project_protection := OLD.project_protection;
  NEW.protection_fee := OLD.protection_fee;
 ELSE
  NEW.project_protection := false;
  NEW.protection_fee := 0;
 END IF;
 RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS retire_project_protection ON public.tasks;
CREATE TRIGGER retire_project_protection BEFORE INSERT OR UPDATE ON public.tasks
 FOR EACH ROW EXECUTE FUNCTION public.retire_project_protection();

UPDATE public.tasks SET project_protection=false, protection_fee=0
 WHERE paid_at IS NULL AND (project_protection OR coalesce(protection_fee,0) <> 0);

COMMENT ON COLUMN public.tasks.project_protection IS 'DEPRECATED: Project Protection is retired; kept only as history on tasks paid before 6 Dec 2026';
COMMENT ON COLUMN public.tasks.protection_fee IS 'DEPRECATED: Project Protection is retired; kept only as the exact amount paid on older tasks';

-- Cancellation: no waiver any more, the 3-5% fee always applies once a worker is assigned.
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
 rate := public.cancellation_fee_rate(t.locked_at, t.deadline, now());
 fee := least(round(base*rate,2), base-gross);
 IF base-gross-fee <= 0 THEN
  RETURN jsonb_build_object('allowed',false,'reason','Nothing would be left to refund. Review the final work instead of cancelling.');
 END IF;
 wfee := CASE WHEN gross>0 THEN least(public.task_marketplace_fee(gross), gross) ELSE 0 END;
 RETURN jsonb_build_object('allowed',true,'stage','after_assignment','base',base,'rate',rate,'fee',fee,'worker_pay',gross,'worker_fee',wfee,'refund',base-gross-fee);
END $$;