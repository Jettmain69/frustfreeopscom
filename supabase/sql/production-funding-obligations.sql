-- Protect funds still owed on other live projects, as well as already earned wallets and reservations.
CREATE FUNCTION public.settlement_funding_liability(_task_id uuid) RETURNS numeric LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT public.live_financial_liability()+coalesce((SELECT sum(greatest(0,coalesce(t.received_payment_amount,t.price+coalesce(t.platform_fee,0))
 -coalesce((SELECT sum(coalesce(e.gross_amount,e.amount)) FROM public.earnings_ledger e WHERE e.task_id=t.id AND e.financial_environment='live'),0)
 -coalesce((SELECT sum(r.amount) FROM public.task_refunds r WHERE r.task_id=t.id AND r.financial_environment='live' AND r.status NOT IN('failed')),0)))
 FROM public.tasks t WHERE t.id<>_task_id AND t.financial_environment='live' AND t.payment_reference LIKE 'whop:pay_%' AND t.status NOT IN('approved','cancelled','taken_down') AND NOT EXISTS(SELECT FROM public.dispute_settlements s WHERE s.task_id=t.id AND s.state='settled')),0) $$;
REVOKE ALL ON FUNCTION public.settlement_funding_liability(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.settlement_funding_liability(uuid) TO service_role;
CREATE OR REPLACE FUNCTION public.finish_dispute_settlement_checked(_id uuid,_refund_reference text,_available_usd numeric) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$ DECLARE s public.dispute_settlements;BEGIN
 PERFORM public.require_live_money();PERFORM pg_advisory_xact_lock(610026);SELECT * INTO s FROM public.dispute_settlements WHERE id=_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Settlement not found';END IF;IF s.state='settled' THEN RETURN;END IF;
 IF _available_usd IS NULL OR _available_usd::text IN('NaN','Infinity','-Infinity') OR _available_usd<public.settlement_funding_liability(s.task_id)+s.credit_delta THEN RAISE EXCEPTION 'Available provider funds do not cover existing liabilities and this award';END IF;
 PERFORM public.finish_dispute_settlement_internal(_id,_refund_reference);END $$;
