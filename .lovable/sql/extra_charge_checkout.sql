CREATE TABLE public.task_extra_charge_payments (
 charge_id uuid PRIMARY KEY REFERENCES public.task_extra_charges(id),
 task_id uuid NOT NULL REFERENCES public.tasks(id),
 client_id uuid NOT NULL REFERENCES public.profiles(user_id),
 worker_id uuid NOT NULL REFERENCES public.profiles(user_id),
 gross_amount numeric NOT NULL CHECK(gross_amount > 0),
 client_fee numeric NOT NULL CHECK(client_fee >= 0),
 worker_fee numeric NOT NULL CHECK(worker_fee >= 0 AND worker_fee <= gross_amount),
 total_amount numeric NOT NULL CHECK(total_amount = gross_amount + client_fee),
 title text NOT NULL,
 checkout_origin text,
 checkout_started_at timestamptz,
 checkout_id text UNIQUE,
 checkout_url text,
 payment_reference text UNIQUE,
 paid_at timestamptz,
 credited_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now()
);
REVOKE ALL ON public.task_extra_charge_payments FROM PUBLIC,anon,authenticated;
GRANT SELECT ON public.task_extra_charge_payments TO authenticated;
GRANT ALL ON public.task_extra_charge_payments TO service_role;
ALTER TABLE public.task_extra_charge_payments ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Participants read extra charge payments" ON public.task_extra_charge_payments FOR SELECT TO authenticated
 USING ((select auth.uid()) IN (client_id,worker_id) OR (select public.is_admin()));
CREATE INDEX extra_payment_task_idx ON public.task_extra_charge_payments(task_id);
CREATE INDEX extra_payment_client_idx ON public.task_extra_charge_payments(client_id,created_at DESC);
CREATE INDEX extra_payment_worker_idx ON public.task_extra_charge_payments(worker_id,credited_at DESC);
CREATE TRIGGER preserve_extra_payments_delete BEFORE DELETE ON public.task_extra_charge_payments FOR EACH ROW EXECUTE FUNCTION public.preserve_audit_evidence();
CREATE TRIGGER preserve_extra_payments_truncate BEFORE TRUNCATE ON public.task_extra_charge_payments FOR EACH STATEMENT EXECUTE FUNCTION public.preserve_audit_evidence();
CREATE TRIGGER ring_extra_payments AFTER INSERT OR UPDATE ON public.task_extra_charge_payments FOR EACH ROW EXECUTE FUNCTION public.ring_users('@task');

CREATE OR REPLACE FUNCTION public.decide_extra_charge(_charge_id uuid,_approve boolean)
RETURNS public.task_extra_charges LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE c public.task_extra_charges; t public.tasks; fee numeric; uid uuid := (select auth.uid());
BEGIN
 SELECT t0.* INTO t FROM public.tasks t0 JOIN public.task_extra_charges e ON e.task_id=t0.id WHERE e.id=_charge_id FOR UPDATE OF t0;
 IF NOT FOUND OR uid IS NULL OR t.client_id <> uid OR EXISTS(SELECT 1 FROM public.profiles WHERE user_id=uid AND access_revoked) THEN RAISE EXCEPTION 'Only the client can decide a pending extra charge'; END IF;
 SELECT * INTO c FROM public.task_extra_charges WHERE id=_charge_id FOR UPDATE;
 IF c.status <> 'pending' OR _approve IS NULL THEN RAISE EXCEPTION 'Only the client can decide a pending extra charge'; END IF;
 IF _approve THEN
  IF t.locked_by IS NULL OR NOT (t.status::text IN ('approved','resolved') OR (t.status::text='locked' AND t.revision_note IS NOT NULL)) THEN RAISE EXCEPTION 'This task cannot accept an extra payment'; END IF;
  fee := public.task_marketplace_fee(c.extra_charge_amount);
  IF fee > c.extra_charge_amount THEN RAISE EXCEPTION 'The extra charge must cover the minimum worker fee of $1'; END IF;
  INSERT INTO public.task_extra_charge_payments(charge_id,task_id,client_id,worker_id,gross_amount,client_fee,worker_fee,total_amount,title)
  VALUES(c.id,t.id,t.client_id,t.locked_by,c.extra_charge_amount,fee,fee,c.extra_charge_amount+fee,t.title);
 END IF;
 UPDATE public.task_extra_charges SET status=CASE WHEN _approve THEN 'approved' ELSE 'declined' END,decided_at=now(),decided_by=uid WHERE id=c.id RETURNING * INTO c;
 RETURN c;
END $$;

CREATE FUNCTION public.prepare_extra_charge_checkout(_charge_id uuid,_origin text)
RETURNS public.task_extra_charge_payments LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE t public.tasks; c public.task_extra_charges; p public.task_extra_charge_payments; uid uuid := (select auth.uid());
BEGIN
 SELECT t0.* INTO t FROM public.tasks t0 JOIN public.task_extra_charges e ON e.task_id=t0.id WHERE e.id=_charge_id FOR UPDATE OF t0;
 IF NOT FOUND OR uid IS NULL OR t.client_id <> uid OR EXISTS(SELECT 1 FROM public.profiles WHERE user_id=uid AND access_revoked) THEN RAISE EXCEPTION 'Extra charge not found'; END IF;
 IF _origin IS NULL OR NOT (_origin ~ '^https://(www\.)?frustfreeops\.com$' OR _origin ~ '^https://[a-z0-9-]+\.lovable\.app$') THEN RAISE EXCEPTION 'Invalid return address'; END IF;
 SELECT * INTO c FROM public.task_extra_charges WHERE id=_charge_id;
 IF c.status='pending' THEN c := public.decide_extra_charge(c.id,true); END IF;
 SELECT * INTO p FROM public.task_extra_charge_payments WHERE charge_id=c.id FOR UPDATE;
 IF NOT FOUND OR c.status <> 'approved' THEN RAISE EXCEPTION 'This extra charge is not awaiting payment'; END IF;
 IF p.paid_at IS NOT NULL THEN RAISE EXCEPTION 'This extra charge has already been paid'; END IF;
 IF p.checkout_url IS NULL AND p.checkout_started_at < now()-interval '23 hours' THEN RAISE EXCEPTION 'The previous checkout needs a Support check before it can be retried'; END IF;
 UPDATE public.task_extra_charge_payments SET checkout_origin=coalesce(checkout_origin,_origin),checkout_started_at=coalesce(checkout_started_at,now()) WHERE charge_id=c.id RETURNING * INTO p;
 RETURN p;
END $$;
REVOKE ALL ON FUNCTION public.prepare_extra_charge_checkout(uuid,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.prepare_extra_charge_checkout(uuid,text) TO authenticated;

CREATE FUNCTION public.credit_extra_charge_internal(_charge_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE p public.task_extra_charge_payments; t public.tasks;
BEGIN
 SELECT t0.* INTO t FROM public.tasks t0 JOIN public.task_extra_charge_payments x ON x.task_id=t0.id WHERE x.charge_id=_charge_id FOR UPDATE OF t0;
 SELECT * INTO p FROM public.task_extra_charge_payments WHERE charge_id=_charge_id FOR UPDATE;
 IF NOT FOUND OR p.paid_at IS NULL OR p.credited_at IS NOT NULL OR t.status::text NOT IN ('approved','resolved') THEN RETURN; END IF;
 UPDATE public.profiles SET wallet_balance=wallet_balance+p.gross_amount-p.worker_fee WHERE user_id=p.worker_id;
 IF NOT FOUND THEN RAISE EXCEPTION 'Worker profile not found'; END IF;
 UPDATE public.task_extra_charge_payments SET credited_at=now() WHERE charge_id=p.charge_id;
END $$;
REVOKE ALL ON FUNCTION public.credit_extra_charge_internal(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.credit_extra_charge_internal(uuid) TO service_role;

CREATE FUNCTION public.settle_extra_charge_internal(_charge_id uuid,_amount numeric,_reference text,_checkout_id text,_currency text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE p public.task_extra_charge_payments;
BEGIN
 PERFORM 1 FROM public.tasks t JOIN public.task_extra_charge_payments x ON x.task_id=t.id WHERE x.charge_id=_charge_id FOR UPDATE OF t;
 SELECT * INTO p FROM public.task_extra_charge_payments WHERE charge_id=_charge_id FOR UPDATE;
 IF NOT FOUND OR _amount IS NULL OR _amount IS DISTINCT FROM p.total_amount OR _currency IS DISTINCT FROM 'usd'
 OR _reference IS NULL OR _reference !~ '^whop:pay_[A-Za-z0-9]+$' OR p.checkout_id IS NULL OR _checkout_id IS DISTINCT FROM p.checkout_id THEN RAISE EXCEPTION 'Extra payment confirmation does not match the checkout'; END IF;
 IF p.paid_at IS NOT NULL THEN
  IF p.payment_reference IS DISTINCT FROM _reference THEN RAISE EXCEPTION 'A second payment needs financial reconciliation'; END IF;
  RETURN;
 END IF;
 UPDATE public.task_extra_charge_payments SET paid_at=now(),payment_reference=_reference WHERE charge_id=p.charge_id;
 PERFORM public.credit_extra_charge_internal(p.charge_id);
END $$;
REVOKE ALL ON FUNCTION public.settle_extra_charge_internal(uuid,numeric,text,text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.settle_extra_charge_internal(uuid,numeric,text,text,text) TO service_role;

CREATE FUNCTION public.credit_completed_extra_charges() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE c uuid;
BEGIN
 IF NEW.status::text IN ('approved','resolved') AND OLD.status IS DISTINCT FROM NEW.status THEN
  FOR c IN SELECT charge_id FROM public.task_extra_charge_payments WHERE task_id=NEW.id AND paid_at IS NOT NULL AND credited_at IS NULL ORDER BY charge_id LOOP
   PERFORM public.credit_extra_charge_internal(c);
  END LOOP;
 END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.credit_completed_extra_charges() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER credit_completed_extra_charges AFTER UPDATE OF status ON public.tasks FOR EACH ROW EXECUTE FUNCTION public.credit_completed_extra_charges();
