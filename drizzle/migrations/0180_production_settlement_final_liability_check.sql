-- The server supplies a freshly retrieved provider balance, never a browser amount.
CREATE FUNCTION public.finish_dispute_settlement_checked(_id uuid,_refund_reference text,_available_usd numeric) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$ DECLARE s public.dispute_settlements;BEGIN
 PERFORM public.require_live_money();PERFORM pg_advisory_xact_lock(610026);SELECT * INTO s FROM public.dispute_settlements WHERE id=_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Settlement not found';END IF;IF s.state='settled' THEN RETURN;END IF;
 IF _available_usd IS NULL OR _available_usd::text IN('NaN','Infinity','-Infinity') OR _available_usd<public.live_financial_liability()+s.credit_delta THEN RAISE EXCEPTION 'Available provider funds do not cover existing liabilities and this award';END IF;
 PERFORM public.finish_dispute_settlement_internal(_id,_refund_reference);END $$;
REVOKE ALL ON FUNCTION public.finish_dispute_settlement_internal(uuid,text) FROM service_role;
REVOKE ALL ON FUNCTION public.finish_dispute_settlement_checked(uuid,text,numeric) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.finish_dispute_settlement_checked(uuid,text,numeric) TO service_role;
