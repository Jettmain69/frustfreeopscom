-- Completion bonuses are separate from hours and never selected by the ordinary approval RPC.
ALTER TABLE public.hourly_assignments ADD COLUMN accepted_cap numeric;
UPDATE public.hourly_assignments a SET accepted_cap=round(t.hourly_rate*t.max_hours,2) FROM public.tasks t WHERE t.id=a.task_id;
CREATE FUNCTION public.hourly_capture_cap() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$ BEGIN
IF TG_TABLE_NAME='hourly_assignments' THEN SELECT round(t.hourly_rate*t.max_hours,2) INTO NEW.accepted_cap FROM public.tasks t WHERE t.id=NEW.task_id;RETURN NEW;END IF;
UPDATE public.hourly_assignments SET accepted_cap=round(NEW.hourly_rate*NEW.max_hours,2) WHERE task_id=NEW.id;RETURN NEW;END $$;
REVOKE ALL ON FUNCTION public.hourly_capture_cap() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER hourly_capture_assignment_cap BEFORE INSERT ON public.hourly_assignments FOR EACH ROW EXECUTE FUNCTION public.hourly_capture_cap();
CREATE TRIGGER hourly_capture_increased_cap AFTER UPDATE OF hourly_rate,max_hours ON public.tasks FOR EACH ROW WHEN (NEW.pricing_type='hourly') EXECUTE FUNCTION public.hourly_capture_cap();
ALTER TABLE public.hourly_payments ADD COLUMN bonus_amount numeric NOT NULL DEFAULT 0;
ALTER TABLE public.hourly_payments ADD CONSTRAINT hourly_bonus_valid CHECK (bonus_amount>=0 AND bonus_amount<=amount AND (bonus_amount=0 OR kind='completion'));
ALTER TABLE public.earnings_ledger DROP CONSTRAINT earnings_ledger_type_check;
ALTER TABLE public.earnings_ledger ADD CONSTRAINT earnings_ledger_type_check CHECK(type IN ('credit','hourly_award','hourly_completion_work','hourly_completion_bonus'));
CREATE OR REPLACE FUNCTION public.hourly_budget(_project uuid) RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
WITH c AS(SELECT coalesce(sum(c.approved),0) approved,coalesce(sum(c.reserve),0) reserved FROM public.hourly_claims c JOIN public.hourly_assignments a ON a.task_id=c.task_id WHERE a.project_id=_project),a AS(SELECT coalesce(sum(round(t.hourly_rate*t.max_hours,2)) FILTER(WHERE t.status::text IN ('locked','agreement_pending')),0) committed,coalesce(sum(round(t.hourly_rate*t.max_hours,2)) FILTER(WHERE t.status::text='open'),0) listed FROM public.hourly_assignments a JOIN public.tasks t ON t.id=a.task_id WHERE a.project_id=_project)
SELECT jsonb_build_object('original',p.original_budget,'authorised',p.budget,'approved',c.approved+coalesce((SELECT sum(h.bonus_amount) FROM public.hourly_payments h JOIN public.hourly_assignments x ON x.task_id=h.task_id WHERE x.project_id=p.id),0),'reserved',c.reserved,'committed',a.committed,'listed',a.listed,'available',p.budget-c.approved-c.reserved-a.committed-coalesce((SELECT sum(h.bonus_amount) FROM public.hourly_payments h JOIN public.hourly_assignments x ON x.task_id=h.task_id WHERE x.project_id=p.id),0)) FROM public.hourly_projects p,c,a WHERE p.id=_project $$;
CREATE FUNCTION public.hourly_completion_quote(_claim uuid) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE c public.hourly_claims;t public.tasks;a public.hourly_assignments;b jsonb;allocated numeric;work_due numeric;bonus numeric;total numeric;available numeric;eligible boolean;BEGIN
PERFORM public.hourly_request_guard();SELECT * INTO c FROM public.hourly_claims WHERE id=_claim;SELECT * INTO t FROM public.tasks WHERE id=c.task_id;
IF auth.uid() IS NULL OR t.client_id IS DISTINCT FROM auth.uid() OR t.pricing_type IS DISTINCT FROM 'hourly' THEN RAISE EXCEPTION 'Task client only';END IF;
SELECT * INTO a FROM public.hourly_assignments WHERE task_id=t.id;b:=public.hourly_budget(a.project_id);
SELECT greatest(c.approved,coalesce(sum(p.amount-p.bonus_amount),0)) INTO allocated FROM public.hourly_payments p WHERE p.claim_id=c.id;
work_due:=greatest(0,c.amount-allocated);bonus:=greatest(0,a.accepted_cap-c.amount-coalesce((SELECT sum(bonus_amount) FROM public.hourly_payments WHERE claim_id=c.id),0));
total:=work_due+bonus;available:=(b->>'available')::numeric+c.reserve-work_due;
eligible:=coalesce(t.status::text='submitted' AND a.ended_at IS NULL AND c.state='client' AND c.review_by>now() AND c.filed_at IS NOT NULL AND c.case_at IS NULL AND c.contested IS NULL AND bonus>0 AND bonus<=available AND total>=1 AND NOT EXISTS(SELECT FROM public.hourly_payments WHERE claim_id=c.id AND state IN('pending','failed','processing')),false);
RETURN jsonb_build_object('eligible',eligible,'claim_id',c.id,'hours',c.hours,'rate',t.hourly_rate,'work',work_due,'approved_work',c.amount,'bonus',bonus,'assignment_cap',a.accepted_cap,'already_allocated',allocated,'earnings',total,'client_fee',public.task_marketplace_fee(total),'total',total+public.task_marketplace_fee(total));END $$;
REVOKE ALL ON FUNCTION public.hourly_completion_quote(uuid) FROM PUBLIC,anon;GRANT EXECUTE ON FUNCTION public.hourly_completion_quote(uuid) TO authenticated,service_role;
CREATE FUNCTION public.hourly_complete_full(_claim uuid,_expected_total numeric) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE c public.hourly_claims;t public.tasks;q jsonb;pid uuid;BEGIN
PERFORM public.hourly_request_guard();SELECT * INTO c FROM public.hourly_claims WHERE id=_claim;SELECT * INTO t FROM public.tasks WHERE id=c.task_id FOR UPDATE;SELECT * INTO c FROM public.hourly_claims WHERE id=_claim FOR UPDATE;
IF auth.uid() IS NULL OR t.client_id IS DISTINCT FROM auth.uid() OR t.pricing_type IS DISTINCT FROM 'hourly' THEN RAISE EXCEPTION 'Task client only';END IF;
PERFORM 1 FROM public.hourly_projects WHERE id=(SELECT project_id FROM public.hourly_assignments WHERE task_id=t.id) FOR UPDATE;
SELECT id INTO pid FROM public.hourly_payments WHERE claim_id=c.id AND kind='completion';IF FOUND THEN RETURN pid;END IF;
q:=public.hourly_completion_quote(c.id);
IF NOT (q->>'eligible')::boolean OR _expected_total IS DISTINCT FROM (q->>'total')::numeric THEN RAISE EXCEPTION 'Review changed. Refresh the claim and check the latest payment and dispute status.';END IF;
UPDATE public.hourly_claims SET state='decided',approved=amount,reserve=0,decided_at=now(),decided_by=auth.uid() WHERE id=c.id;
pid:=public.hourly_make_payment(c.id,'completion',(q->>'earnings')::numeric);
UPDATE public.hourly_payments SET bonus_amount=(q->>'bonus')::numeric WHERE id=pid;
PERFORM public.hourly_notice(t.id,'completion_approved',q||jsonb_build_object('message','The client accepted the completed scope and voluntarily approved a completion bonus. Earnings await payment confirmation.'),t.locked_by);
RETURN pid;END $$;
REVOKE ALL ON FUNCTION public.hourly_complete_full(uuid,numeric) FROM PUBLIC,anon;GRANT EXECUTE ON FUNCTION public.hourly_complete_full(uuid,numeric) TO authenticated,service_role;
CREATE OR REPLACE FUNCTION public.settle_hourly_payment(_id uuid,_amount numeric,_reference text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$ DECLARE p public.hourly_payments;t public.tasks;c public.hourly_claims;gross numeric;fee numeric;got numeric;done boolean;BEGIN SELECT * INTO p FROM public.hourly_payments WHERE id=_id;SELECT * INTO t FROM public.tasks WHERE id=p.task_id FOR UPDATE;SELECT * INTO p FROM public.hourly_payments WHERE id=_id FOR UPDATE;
IF p.id IS NULL OR _amount IS NULL OR _amount::text IN ('NaN','Infinity','-Infinity') OR _amount<p.amount+p.client_fee OR _reference IS NULL OR _reference!~'^whop:pay_[A-Za-z0-9]+$' THEN RAISE EXCEPTION 'Valid full payment confirmation required';END IF;IF p.state='paid' THEN RETURN;END IF;UPDATE public.hourly_payments SET state='paid',paid_at=now(),received=_amount,reference=_reference WHERE id=p.id;
UPDATE public.profiles SET wallet_balance=wallet_balance+p.amount-p.worker_fee WHERE user_id=t.locked_by;IF NOT FOUND THEN RAISE EXCEPTION 'Worker profile missing';END IF;
IF p.kind='completion' THEN
-- Split the already-snapshotted combined fee proportionally; the remainder keeps every cent balanced.
IF p.amount-p.bonus_amount>0 THEN
INSERT INTO public.earnings_ledger(worker_id,task_id,amount,type,gross_amount,commission_amount,client_fee_amount,client_total_amount)
VALUES(t.locked_by,t.id,(p.amount-p.bonus_amount)-round(p.worker_fee*(p.amount-p.bonus_amount)/p.amount,2),'hourly_completion_work',p.amount-p.bonus_amount,round(p.worker_fee*(p.amount-p.bonus_amount)/p.amount,2),round(p.client_fee*(p.amount-p.bonus_amount)/p.amount,2),(p.amount-p.bonus_amount)+round(p.client_fee*(p.amount-p.bonus_amount)/p.amount,2));END IF;
INSERT INTO public.earnings_ledger(worker_id,task_id,amount,type,gross_amount,commission_amount,client_fee_amount,client_total_amount)
VALUES(t.locked_by,t.id,p.bonus_amount-(p.worker_fee-round(p.worker_fee*(p.amount-p.bonus_amount)/p.amount,2)),'hourly_completion_bonus',p.bonus_amount,p.worker_fee-round(p.worker_fee*(p.amount-p.bonus_amount)/p.amount,2),p.client_fee-round(p.client_fee*(p.amount-p.bonus_amount)/p.amount,2),p.bonus_amount+p.client_fee-round(p.client_fee*(p.amount-p.bonus_amount)/p.amount,2));
ELSE INSERT INTO public.earnings_ledger(worker_id,task_id,amount,type,gross_amount,commission_amount,client_fee_amount,client_total_amount) VALUES(t.locked_by,t.id,p.amount-p.worker_fee,CASE WHEN p.kind='award' THEN 'hourly_award' ELSE 'credit' END,p.amount,p.worker_fee,p.client_fee,p.amount+p.client_fee); END IF;
SELECT sum(amount),sum(client_fee),sum(received) INTO gross,fee,got FROM public.hourly_payments WHERE task_id=t.id AND state='paid';SELECT * INTO c FROM public.hourly_claims WHERE id=p.claim_id;done:=c.state='decided' AND NOT EXISTS(SELECT FROM public.hourly_payments WHERE task_id=t.id AND state<>'paid');
UPDATE public.tasks SET price=gross,approved_price=gross,min_price=gross,max_price=gross,platform_fee=fee,paid_at=now(),payment_reference=_reference,received_payment_amount=got,received_payment_currency='USD',hourly_charge_status=CASE WHEN done THEN 'paid' ELSE 'pending' END WHERE id=t.id;
IF done AND t.status::text IN ('submitted','disputed') THEN UPDATE public.tasks SET status=CASE WHEN t.status::text='disputed' THEN 'resolved'::public.task_status ELSE 'approved'::public.task_status END,flagged_for_admin=false WHERE id=t.id;END IF;PERFORM public.hourly_notice(t.id,'payment_confirmed',jsonb_build_object('amount',p.amount,'approved_work',p.amount-p.bonus_amount,'completion_bonus',p.bonus_amount,'message','Hourly payment confirmed. Approved work: $'||(p.amount-p.bonus_amount)::text||'. Completion bonus: $'||p.bonus_amount::text),t.locked_by);END $$;
