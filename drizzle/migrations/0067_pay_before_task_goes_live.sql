CREATE OR REPLACE FUNCTION public.submit_task_for_pricing(_title text, _description text, _category text, _min_price numeric, _max_price numeric, _deadline timestamp with time zone, _task_id uuid DEFAULT NULL::uuid)
 RETURNS tasks LANGUAGE plpgsql SECURITY DEFINER SET search_path TO ''
AS $function$
-- Standard tasks skip admin pricing review: price and fees are fixed here and the task waits only for the client's payment, which puts it live.
DECLARE result public.tasks;
BEGIN
 PERFORM 1 FROM public.profiles WHERE user_id=(select auth.uid()) FOR UPDATE;
 IF NOT EXISTS(SELECT 1 FROM public.profiles WHERE user_id=(select auth.uid()) AND length(btrim(coalesce(business_name,''))) BETWEEN 2 AND 120 AND length(btrim(coalesce(typical_needs,''))) BETWEEN 3 AND 1000) THEN RAISE EXCEPTION 'Complete profile setup before posting a task'; END IF;
 IF (select auth.uid()) IS NULL OR NOT EXISTS(SELECT 1 FROM public.user_roles WHERE user_id=(select auth.uid()) AND role='client') THEN RAISE EXCEPTION 'Clients only'; END IF;
 IF _min_price IS NULL OR _max_price IS NULL OR _min_price::text IN ('NaN','Infinity','-Infinity') OR _min_price <= 0 OR _min_price <> _max_price OR _min_price >= 400 OR _min_price<>round(_min_price,2) THEN RAISE EXCEPTION 'Enter one fixed USD price under $400 with no more than two decimals'; END IF;
 IF _deadline IS NULL OR _title IS NULL OR _description IS NULL OR _category IS NULL THEN RAISE EXCEPTION 'Complete all task details'; END IF;
 IF _deadline<=now() THEN RAISE EXCEPTION 'Choose a future deadline'; END IF;
 IF _task_id IS NULL THEN
 INSERT INTO public.tasks(client_id,title,description,category,min_price,max_price,price,approved_price,platform_fee,protection_fee,status,deadline) VALUES((select auth.uid()),btrim(_title),btrim(_description),_category,_min_price,_max_price,_min_price,_min_price,public.task_marketplace_fee(_min_price),0,'payment_due',_deadline) RETURNING * INTO result;
 ELSE
 UPDATE public.tasks SET title=btrim(_title),description=btrim(_description),category=_category,min_price=_min_price,max_price=_max_price,approved_price=_min_price,price=_min_price,platform_fee=public.task_marketplace_fee(_min_price),protection_fee=0,status='payment_due',deadline=_deadline,pricing_review_comment=NULL,pricing_reviewed_by=NULL,pricing_reviewed_at=NULL WHERE id=_task_id AND client_id=(select auth.uid()) AND status='needs_client_revision' RETURNING * INTO result;
 IF NOT FOUND THEN RAISE EXCEPTION 'Only your returned tasks can be edited and resubmitted'; END IF;
 END IF;
 RETURN result;
END; $function$;

CREATE OR REPLACE FUNCTION public.confirm_task_payment_internal(_task_id uuid, _amount numeric, _reference text, _actor uuid)
 RETURNS tasks LANGUAGE plpgsql SECURITY DEFINER SET search_path TO ''
AS $function$
DECLARE t public.tasks; result public.tasks; c public.scheduled_calls;
BEGIN
 IF _actor IS NULL AND (_amount IS NULL OR _amount::text IN ('NaN','Infinity','-Infinity') OR _amount<=0 OR _reference IS NULL OR _reference !~ '^whop:pay_[A-Za-z0-9]+$') THEN RAISE EXCEPTION 'Valid Whop funding confirmation is required'; END IF;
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
END $function$;

CREATE OR REPLACE FUNCTION public.decide_task_negotiation(_negotiation_id uuid, _accept boolean)
 RETURNS tasks LANGUAGE plpgsql SECURITY DEFINER SET search_path TO ''
AS $function$
DECLARE t public.tasks; n public.task_negotiations;
BEGIN
 SELECT t0.* INTO t FROM public.tasks t0 JOIN public.task_negotiations n0 ON n0.task_id=t0.id WHERE n0.id=_negotiation_id FOR UPDATE OF t0;
 IF NOT FOUND OR (select auth.uid()) IS NULL OR t.client_id<>(select auth.uid()) OR NOT EXISTS(SELECT 1 FROM public.user_roles WHERE user_id=(select auth.uid()) AND role='client') THEN RAISE EXCEPTION 'Only the task client can decide'; END IF;
 SELECT * INTO n FROM public.task_negotiations WHERE id=_negotiation_id FOR UPDATE;
 IF n.status<>'active' OR t.active_negotiation_id IS DISTINCT FROM n.id OR t.status<>'open' THEN RAISE EXCEPTION 'This request is no longer active'; END IF;
 IF _accept IS NULL THEN RAISE EXCEPTION 'Choose accept or decline'; END IF;
 IF _accept THEN
  IF NOT EXISTS(SELECT 1 FROM public.user_roles r WHERE r.user_id=n.worker_id AND r.role='worker') OR NOT public.worker_payout_verified(n.worker_id) THEN RAISE EXCEPTION 'Worker identity verification is required'; END IF;
  IF t.deadline IS NOT NULL AND t.deadline<=now() THEN RAISE EXCEPTION 'The task deadline has passed; decline this worker'; END IF;
 END IF;
 UPDATE public.task_negotiations SET status=CASE WHEN _accept THEN 'accepted' ELSE 'declined' END,decided_at=now() WHERE id=n.id;
 IF _accept THEN PERFORM public.lock_task_to_worker_internal(t.id, n.worker_id);
 ELSE UPDATE public.tasks SET active_negotiation_id=NULL WHERE id=t.id; END IF;
 SELECT * INTO t FROM public.tasks WHERE id=t.id;
 RETURN t;
END; $function$;

COMMENT ON COLUMN public.task_negotiations.accept_on_payment IS 'DEPRECATED: unused. Tasks are paid before they go live, so accepting a worker assigns them at once.';

CREATE OR REPLACE FUNCTION public.client_cancel_task(_task_id uuid)
 RETURNS tasks LANGUAGE plpgsql SECURITY DEFINER SET search_path TO ''
AS $function$ DECLARE t public.tasks; base numeric; fee numeric; payment text; BEGIN
 SELECT * INTO t FROM public.tasks WHERE id=_task_id FOR UPDATE;
 IF NOT FOUND OR t.client_id IS DISTINCT FROM (select auth.uid()) THEN RAISE EXCEPTION 'Task not found'; END IF;
 IF t.status='cancelled' AND EXISTS(SELECT 1 FROM public.task_refunds WHERE task_id=t.id) THEN RETURN t; END IF;
 -- A standard task the client has not paid for is not live yet: withdraw it at no charge, nothing to refund.
 IF t.paid_at IS NULL AND t.status='payment_due' AND t.locked_by IS NULL THEN
  UPDATE public.tasks SET status='cancelled',cancelled_at=now(),active_negotiation_id=NULL,cancellation_fee=0,refund_amount=0 WHERE id=t.id RETURNING * INTO t;
  RETURN t;
 END IF;
 IF t.paid_at IS NULL THEN RAISE EXCEPTION 'Task must be funded'; END IF;
 IF NOT ((t.status='open' AND t.locked_by IS NULL AND t.active_negotiation_id IS NULL) OR (t.status='locked' AND t.project_protection)) THEN RAISE EXCEPTION 'This task is not eligible for cancellation'; END IF;
 payment:=substring(t.payment_reference FROM '^whop:(pay_[A-Za-z0-9]+)$');
 IF payment IS NULL THEN RAISE EXCEPTION 'A confirmed Whop payment reference is required for an automatic refund'; END IF;
 base:=coalesce(t.finalized_price,t.approved_price,t.price); fee:=CASE WHEN t.project_protection THEN 0 ELSE round(base*0.05,2) END;
 INSERT INTO public.task_refunds(task_id,client_id,payment_id,amount) VALUES(t.id,t.client_id,payment,base-fee);
 UPDATE public.tasks SET status='cancelled',cancelled_at=now(),cancellation_fee=fee,refund_amount=base-fee,refund_status='pending',lock_expires_at=NULL WHERE id=t.id RETURNING * INTO t;
 IF t.locked_by IS NOT NULL THEN INSERT INTO public.worker_notifications(worker_id,task_id,kind,title,body) VALUES(t.locked_by,t.id,'task_cancelled',t.title,'The client cancelled this protected task. Stop work; the refund is being processed.') ON CONFLICT(worker_id,task_id,kind) DO NOTHING; END IF;
 RETURN t; END $function$;