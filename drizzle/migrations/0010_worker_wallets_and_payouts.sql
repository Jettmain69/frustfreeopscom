ALTER TABLE public.profiles ADD COLUMN wallet_balance numeric(14,2) NOT NULL DEFAULT 0, ADD COLUMN payout_preference text NOT NULL DEFAULT 'weekly';
ALTER TABLE public.profiles ADD CONSTRAINT wallet_balance_nonnegative CHECK (wallet_balance >= 0), ADD CONSTRAINT payout_preference_valid CHECK (payout_preference IN ('instant','weekly','monthly'));
CREATE TABLE public.earnings_ledger (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), worker_id uuid NOT NULL REFERENCES public.profiles(user_id), task_id uuid NOT NULL REFERENCES public.tasks(id), amount numeric(14,2) NOT NULL CHECK (amount >= 0), type text NOT NULL DEFAULT 'credit' CHECK (type = 'credit'), created_at timestamptz NOT NULL DEFAULT now(), UNIQUE(task_id,type));
GRANT SELECT ON public.earnings_ledger TO authenticated;
GRANT ALL ON public.earnings_ledger TO service_role;
ALTER TABLE public.earnings_ledger ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Workers and admins read earnings" ON public.earnings_ledger FOR SELECT TO authenticated USING (worker_id=(select auth.uid()) OR (select public.is_admin()));
CREATE INDEX earnings_worker_created_idx ON public.earnings_ledger(worker_id,created_at DESC);
CREATE TABLE public.payout_requests (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), worker_id uuid NOT NULL REFERENCES public.profiles(user_id), amount numeric(14,2) NOT NULL CHECK (amount > 0), status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','processing','completed')), requested_at timestamptz NOT NULL DEFAULT now(), payout_preference text NOT NULL CHECK (payout_preference IN ('instant','weekly','monthly')), completed_at timestamptz, completed_by uuid, completed_by_email text);
GRANT SELECT ON public.payout_requests TO authenticated;
GRANT ALL ON public.payout_requests TO service_role;
ALTER TABLE public.payout_requests ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Workers and admins read payouts" ON public.payout_requests FOR SELECT TO authenticated USING (worker_id=(select auth.uid()) OR (select public.is_admin()));
CREATE INDEX payouts_worker_requested_idx ON public.payout_requests(worker_id,requested_at DESC);
CREATE INDEX payouts_status_requested_idx ON public.payout_requests(status,requested_at,id);
CREATE TRIGGER preserve_earnings BEFORE UPDATE OR DELETE ON public.earnings_ledger FOR EACH ROW EXECUTE FUNCTION public.preserve_audit_evidence();
CREATE TRIGGER preserve_earnings_truncate BEFORE TRUNCATE ON public.earnings_ledger FOR EACH STATEMENT EXECUTE FUNCTION public.preserve_audit_evidence();
CREATE TRIGGER preserve_payout_deletions BEFORE DELETE ON public.payout_requests FOR EACH ROW EXECUTE FUNCTION public.preserve_audit_evidence();
CREATE TRIGGER preserve_payout_truncate BEFORE TRUNCATE ON public.payout_requests FOR EACH STATEMENT EXECUTE FUNCTION public.preserve_audit_evidence();
CREATE FUNCTION public.set_payout_preference(_preference text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF (select auth.uid()) IS NULL OR NOT EXISTS(SELECT 1 FROM public.user_roles WHERE user_id=(select auth.uid()) AND role='worker') THEN RAISE EXCEPTION 'Workers only'; END IF;
 IF _preference IS NULL OR _preference NOT IN ('instant','weekly','monthly') THEN RAISE EXCEPTION 'Choose Instant, Weekly or Monthly'; END IF;
 UPDATE public.profiles SET payout_preference=_preference WHERE user_id=(select auth.uid());
END; $$;
CREATE FUNCTION public.request_withdrawal(_amount numeric) RETURNS public.payout_requests LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE p public.profiles; result public.payout_requests;
BEGIN
 IF (select auth.uid()) IS NULL OR NOT EXISTS(SELECT 1 FROM public.user_roles WHERE user_id=(select auth.uid()) AND role='worker') THEN RAISE EXCEPTION 'Workers only'; END IF;
 IF _amount IS NULL OR _amount::text IN ('NaN','Infinity','-Infinity') OR _amount <= 0 OR _amount <> round(_amount,2) THEN RAISE EXCEPTION 'Enter a positive amount with no more than two decimals'; END IF;
 SELECT * INTO p FROM public.profiles WHERE user_id=(select auth.uid()) FOR UPDATE;
 IF NOT FOUND OR _amount > p.wallet_balance THEN RAISE EXCEPTION 'Amount exceeds your available balance'; END IF;
 UPDATE public.profiles SET wallet_balance=wallet_balance-_amount WHERE user_id=p.user_id;
 INSERT INTO public.payout_requests(worker_id,amount,payout_preference) VALUES(p.user_id,_amount,p.payout_preference) RETURNING * INTO result;
 RETURN result;
END; $$;
CREATE FUNCTION public.admin_mark_payout_paid(_request_id uuid) RETURNS public.payout_requests LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE result public.payout_requests;
BEGIN
 IF (select auth.uid()) IS NULL OR NOT (select public.is_admin()) THEN RAISE EXCEPTION 'Admins only'; END IF;
 UPDATE public.payout_requests SET status='completed',completed_at=now(),completed_by=(select auth.uid()),completed_by_email=(select auth.jwt())->>'email' WHERE id=_request_id AND status IN ('pending','processing') RETURNING * INTO result;
 IF NOT FOUND THEN RAISE EXCEPTION 'This request is already completed or unavailable'; END IF;
 RETURN result;
END; $$;
CREATE FUNCTION public.admin_payout_requests(_page integer DEFAULT 0) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE result jsonb;
BEGIN
 IF NOT (select public.is_admin()) THEN RAISE EXCEPTION 'Admins only'; END IF;
 IF _page IS NULL OR _page < 0 THEN RAISE EXCEPTION 'Invalid page'; END IF;
 SELECT jsonb_build_object('liability',COALESCE((SELECT sum(amount) FROM public.payout_requests WHERE status IN ('pending','processing')),0),'total',(SELECT count(*) FROM public.payout_requests WHERE status IN ('pending','processing')),'requests',COALESCE((SELECT jsonb_agg(to_jsonb(r) ORDER BY r.requested_at,r.id) FROM (SELECT q.*,p.name AS worker_name,p.email AS worker_email FROM public.payout_requests q JOIN public.profiles p ON p.user_id=q.worker_id WHERE q.status IN ('pending','processing') ORDER BY q.requested_at,q.id LIMIT 25 OFFSET (_page::bigint*25)) r),'[]'::jsonb)) INTO result;
 RETURN result;
END; $$;
REVOKE ALL ON FUNCTION public.set_payout_preference(text),public.request_withdrawal(numeric),public.admin_mark_payout_paid(uuid),public.admin_payout_requests(integer) FROM public,anon;
GRANT EXECUTE ON FUNCTION public.set_payout_preference(text),public.request_withdrawal(numeric),public.admin_mark_payout_paid(uuid),public.admin_payout_requests(integer) TO authenticated,service_role;