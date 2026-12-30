-- Owner's decision (30 Dec 2026): minimum withdrawal $5.00 instead of $10.00. Every other check is unchanged.
CREATE OR REPLACE FUNCTION public.request_withdrawal(_amount numeric)
 RETURNS payout_requests
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$ DECLARE p public.profiles;result public.payout_requests;BEGIN
 PERFORM public.require_live_money(); PERFORM pg_advisory_xact_lock(610026);
 IF (SELECT auth.uid()) IS NULL OR NOT EXISTS(SELECT FROM public.user_roles WHERE user_id=(SELECT auth.uid()) AND role='worker') THEN RAISE EXCEPTION 'Workers only';END IF;
 IF _amount IS NULL OR _amount::text IN('NaN','Infinity','-Infinity') OR _amount<>round(_amount,2) THEN RAISE EXCEPTION 'Enter a USD amount with no more than two decimals';END IF;
 IF _amount<5 THEN RAISE EXCEPTION 'The minimum withdrawal is $5.00';END IF;
 SELECT * INTO p FROM public.profiles WHERE user_id=(SELECT auth.uid()) FOR UPDATE;
 IF NOT FOUND OR NOT public.worker_whop_approved(p.user_id) THEN RAISE EXCEPTION 'Complete live payout verification before withdrawing funds';END IF;
 IF p.access_revoked OR p.deactivated_at IS NOT NULL THEN RAISE EXCEPTION 'Your account is not active';END IF;
 PERFORM public.assert_worker_financial_clearance(p.user_id);
 IF EXISTS(SELECT FROM public.payout_requests WHERE worker_id=p.user_id AND status='pending') THEN RAISE EXCEPTION 'A withdrawal is already being started. Please wait a moment.';END IF;
 IF _amount>p.wallet_balance OR _amount>public.worker_available_earned_balance(p.user_id) THEN RAISE EXCEPTION 'Amount exceeds your available earned balance';END IF;
 UPDATE public.profiles SET wallet_balance=wallet_balance-_amount WHERE user_id=p.user_id;
 INSERT INTO public.payout_requests(worker_id,amount,payout_preference) VALUES(p.user_id,_amount,p.payout_preference) RETURNING * INTO result;
 INSERT INTO public.payout_ledger(payout_request_id,worker_id,entry_type,from_status,to_status,amount,wallet_delta) VALUES(result.id,result.worker_id,'reserve',NULL,'pending',result.amount,-result.amount);
 RETURN result; END $function$;