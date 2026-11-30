ALTER TABLE public.payout_requests ADD COLUMN IF NOT EXISTS whop_transfer_id text, ADD COLUMN IF NOT EXISTS whop_payout_id text, ADD COLUMN IF NOT EXISTS failure_reason text, ADD COLUMN IF NOT EXISTS failed_at timestamptz, ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();
ALTER TABLE public.payout_requests DROP CONSTRAINT payout_requests_status_check;
ALTER TABLE public.payout_requests ADD CONSTRAINT payout_requests_status_check CHECK (status IN ('pending','processing','completed','failed'));
CREATE UNIQUE INDEX IF NOT EXISTS payout_requests_whop_payout_id_key ON public.payout_requests(whop_payout_id) WHERE whop_payout_id IS NOT NULL;
COMMENT ON COLUMN public.payout_requests.completed_by IS 'DEPRECATED: payouts complete automatically via Whop webhooks';
COMMENT ON COLUMN public.payout_requests.completed_by_email IS 'DEPRECATED: payouts complete automatically via Whop webhooks';

CREATE OR REPLACE FUNCTION public.request_withdrawal(_amount numeric)
RETURNS public.payout_requests LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $function$
DECLARE p public.profiles; result public.payout_requests;
BEGIN
 IF (select auth.uid()) IS NULL OR NOT EXISTS(SELECT 1 FROM public.user_roles WHERE user_id=(select auth.uid()) AND role='worker') THEN RAISE EXCEPTION 'Workers only'; END IF;
 IF _amount IS NULL OR _amount::text IN ('NaN','Infinity','-Infinity') OR _amount <> round(_amount,2) THEN RAISE EXCEPTION 'Enter a USD amount with no more than two decimals'; END IF;
 IF _amount < 10 THEN RAISE EXCEPTION 'The minimum withdrawal is $10.00'; END IF;
 SELECT * INTO p FROM public.profiles WHERE user_id=(select auth.uid()) FOR UPDATE;
 IF NOT FOUND OR NOT public.worker_payout_verified(p.user_id) THEN RAISE EXCEPTION 'Complete live payout verification before withdrawing funds'; END IF;
 IF EXISTS(SELECT 1 FROM public.payout_requests WHERE worker_id=p.user_id AND status='pending') THEN RAISE EXCEPTION 'A withdrawal is already being started. Please wait a moment.'; END IF;
 IF _amount > p.wallet_balance THEN RAISE EXCEPTION 'Amount exceeds your available balance'; END IF;
 UPDATE public.profiles SET wallet_balance=wallet_balance-_amount WHERE user_id=p.user_id;
 INSERT INTO public.payout_requests(worker_id,amount,payout_preference) VALUES(p.user_id,_amount,p.payout_preference) RETURNING * INTO result;
 RETURN result;
END $function$;

-- Service-role only: record Whop progress for a withdrawal.
CREATE OR REPLACE FUNCTION public.payout_mark_processing_internal(_id uuid, _transfer_id text, _payout_id text, _note text)
RETURNS public.payout_requests LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE r public.payout_requests;
BEGIN
 UPDATE public.payout_requests SET status='processing', whop_transfer_id=coalesce(_transfer_id,whop_transfer_id), whop_payout_id=coalesce(_payout_id,whop_payout_id), failure_reason=_note, updated_at=now()
 WHERE id=_id AND status IN ('pending','processing') RETURNING * INTO r;
 IF NOT FOUND THEN RAISE EXCEPTION 'Withdrawal not found or already finished'; END IF;
 RETURN r;
END $$;

-- Service-role only: finish a withdrawal; a failure returns the reserved amount to the wallet exactly once.
CREATE OR REPLACE FUNCTION public.payout_finish_internal(_id uuid, _completed boolean, _reason text)
RETURNS public.payout_requests LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE r public.payout_requests;
BEGIN
 SELECT * INTO r FROM public.payout_requests WHERE id=_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Withdrawal not found'; END IF;
 IF r.status IN ('completed','failed') THEN RETURN r; END IF;
 IF _completed THEN
  UPDATE public.payout_requests SET status='completed', completed_at=now(), failure_reason=NULL, updated_at=now() WHERE id=_id RETURNING * INTO r;
 ELSE
  PERFORM 1 FROM public.profiles WHERE user_id=r.worker_id FOR UPDATE;
  UPDATE public.profiles SET wallet_balance=wallet_balance+r.amount WHERE user_id=r.worker_id;
  UPDATE public.payout_requests SET status='failed', failed_at=now(), failure_reason=coalesce(_reason,'Payout failed'), updated_at=now() WHERE id=_id RETURNING * INTO r;
 END IF;
 RETURN r;
END $$;
REVOKE EXECUTE ON FUNCTION public.payout_mark_processing_internal(uuid,text,text,text) FROM public, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.payout_finish_internal(uuid,boolean,text) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.payout_mark_processing_internal(uuid,text,text,text) TO service_role;
GRANT EXECUTE ON FUNCTION public.payout_finish_internal(uuid,boolean,text) TO service_role;

DROP FUNCTION IF EXISTS public.admin_mark_payout_paid(uuid);

CREATE OR REPLACE FUNCTION public.admin_payout_requests(_page integer DEFAULT 0)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO '' AS $function$
DECLARE result jsonb;
BEGIN
 IF NOT (select public.is_admin()) THEN RAISE EXCEPTION 'Admins only'; END IF;
 IF _page IS NULL OR _page < 0 THEN RAISE EXCEPTION 'Invalid page'; END IF;
 SELECT jsonb_build_object(
  'liability',COALESCE((SELECT sum(amount) FROM public.payout_requests WHERE status IN ('pending','processing')),0),
  'outstanding',(SELECT count(*) FROM public.payout_requests WHERE status IN ('pending','processing')),
  'total',(SELECT count(*) FROM public.payout_requests),
  'requests',COALESCE((SELECT jsonb_agg(to_jsonb(r) ORDER BY r.requested_at DESC,r.id) FROM (SELECT q.*,p.name AS worker_name,p.email AS worker_email FROM public.payout_requests q JOIN public.profiles p ON p.user_id=q.worker_id ORDER BY q.requested_at DESC,q.id LIMIT 25 OFFSET (_page::bigint*25)) r),'[]'::jsonb)) INTO result;
 RETURN result;
END; $function$;