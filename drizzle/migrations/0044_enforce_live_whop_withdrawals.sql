CREATE TRIGGER sync_worker_whop_environment BEFORE UPDATE OF whop_account_environment ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.sync_worker_whop_identity();
CREATE OR REPLACE FUNCTION public.request_withdrawal(_amount numeric) RETURNS public.payout_requests LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE p public.profiles; result public.payout_requests;
BEGIN
 IF (select auth.uid()) IS NULL OR NOT EXISTS(SELECT 1 FROM public.user_roles WHERE user_id=(select auth.uid()) AND role='worker') THEN RAISE EXCEPTION 'Workers only'; END IF;
 IF _amount IS NULL OR _amount::text IN ('NaN','Infinity','-Infinity') OR _amount <= 0 OR _amount <> round(_amount,2) THEN RAISE EXCEPTION 'Enter a positive amount with no more than two decimals'; END IF;
 SELECT * INTO p FROM public.profiles WHERE user_id=(select auth.uid()) FOR UPDATE;
 IF NOT FOUND OR NOT public.worker_payout_verified(p.user_id) THEN RAISE EXCEPTION 'Complete live payout verification before withdrawing funds'; END IF;
 IF _amount > p.wallet_balance THEN RAISE EXCEPTION 'Amount exceeds your available balance'; END IF;
 UPDATE public.profiles SET wallet_balance=wallet_balance-_amount WHERE user_id=p.user_id;
 INSERT INTO public.payout_requests(worker_id,amount,payout_preference) VALUES(p.user_id,_amount,p.payout_preference) RETURNING * INTO result;
 RETURN result;
END $$;