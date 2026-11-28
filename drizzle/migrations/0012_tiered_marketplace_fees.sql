CREATE FUNCTION public.task_marketplace_fee(_price numeric) RETURNS numeric LANGUAGE sql IMMUTABLE STRICT SET search_path='' AS $$ SELECT CASE WHEN _price < 20 THEN greatest(1::numeric,round(_price*0.10,2)) WHEN _price < 100 THEN round(_price*0.08,2) WHEN _price < 500 THEN round(_price*0.06,2) ELSE round(_price*0.05,2) END; $$;
GRANT EXECUTE ON FUNCTION public.task_marketplace_fee(numeric) TO anon,authenticated,service_role;
ALTER TABLE public.earnings_ledger ADD COLUMN client_fee_amount numeric(14,2), ADD COLUMN client_total_amount numeric(14,2);
CREATE OR REPLACE FUNCTION public.credit_approved_task_wallet() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE worker_fee numeric; client_fee numeric; net numeric;
BEGIN
 IF NEW.status <> 'approved'::public.task_status OR OLD.status = 'approved'::public.task_status THEN RETURN NEW; END IF;
 IF OLD.status <> 'submitted'::public.task_status OR NEW.locked_by IS NULL THEN RAISE EXCEPTION 'Only submitted work assigned to a worker can be approved'; END IF;
 worker_fee := public.task_marketplace_fee(NEW.price);
 client_fee := public.task_marketplace_fee(NEW.price);
 IF worker_fee > NEW.price THEN RAISE EXCEPTION 'The minimum worker fee is $1; task price must cover this fee'; END IF;
 net := NEW.price-worker_fee;
 IF NOT EXISTS(SELECT 1 FROM public.user_roles WHERE user_id=NEW.locked_by AND role='worker') THEN RAISE EXCEPTION 'The assigned account must be a worker'; END IF;
 UPDATE public.profiles SET wallet_balance=wallet_balance+net WHERE user_id=NEW.locked_by;
 IF NOT FOUND THEN RAISE EXCEPTION 'Worker profile not found'; END IF;
 INSERT INTO public.earnings_ledger(worker_id,task_id,amount,type,gross_amount,commission_amount,client_fee_amount,client_total_amount) VALUES(NEW.locked_by,NEW.id,net,'credit',NEW.price,worker_fee,client_fee,NEW.price+client_fee);
 RETURN NEW;
END; $$;
COMMENT ON TABLE public.wallet_commission_settings IS 'DEPRECATED: replaced by task_marketplace_fee tier calculation; private legacy configuration is intentionally unused';