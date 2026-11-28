CREATE TABLE public.wallet_commission_settings (id boolean PRIMARY KEY DEFAULT true CHECK (id), commission_type text CHECK (commission_type IN ('percentage','fixed')), commission_value numeric(14,4), CHECK ((commission_type IS NULL AND commission_value IS NULL) OR (commission_type IS NOT NULL AND commission_value IS NOT NULL AND commission_value >= 0 AND commission_value::text NOT IN ('NaN','Infinity','-Infinity') AND (commission_type <> 'percentage' OR commission_value <= 100))));
GRANT ALL ON public.wallet_commission_settings TO service_role;
ALTER TABLE public.wallet_commission_settings ENABLE ROW LEVEL SECURITY;
INSERT INTO public.wallet_commission_settings(id) VALUES(true);
ALTER TABLE public.earnings_ledger ADD COLUMN gross_amount numeric(14,2), ADD COLUMN commission_amount numeric(14,2);
CREATE FUNCTION public.credit_approved_task_wallet() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE settings public.wallet_commission_settings; commission numeric; net numeric;
BEGIN
 IF NEW.status <> 'approved'::public.task_status OR OLD.status = 'approved'::public.task_status THEN RETURN NEW; END IF;
 IF OLD.status <> 'submitted'::public.task_status OR NEW.locked_by IS NULL THEN RAISE EXCEPTION 'Only submitted work assigned to a worker can be approved'; END IF;
 SELECT * INTO settings FROM public.wallet_commission_settings WHERE id=true FOR SHARE;
 IF settings.commission_type IS NULL OR settings.commission_value IS NULL THEN RAISE EXCEPTION 'Task approval is paused until the platform commission is configured'; END IF;
 commission := CASE settings.commission_type WHEN 'percentage' THEN round(NEW.price * settings.commission_value / 100,2) ELSE round(settings.commission_value,2) END;
 IF commission > NEW.price THEN RAISE EXCEPTION 'Commission exceeds the task price'; END IF;
 net := NEW.price-commission;
 IF NOT EXISTS(SELECT 1 FROM public.user_roles WHERE user_id=NEW.locked_by AND role='worker') THEN RAISE EXCEPTION 'The assigned account must be a worker'; END IF;
 UPDATE public.profiles SET wallet_balance=wallet_balance+net WHERE user_id=NEW.locked_by;
 IF NOT FOUND THEN RAISE EXCEPTION 'Worker profile not found'; END IF;
 INSERT INTO public.earnings_ledger(worker_id,task_id,amount,type,gross_amount,commission_amount) VALUES(NEW.locked_by,NEW.id,net,'credit',NEW.price,commission);
 RETURN NEW;
END; $$;
REVOKE ALL ON FUNCTION public.credit_approved_task_wallet() FROM public,anon,authenticated;
CREATE TRIGGER credit_approved_task_wallet BEFORE UPDATE OF status ON public.tasks FOR EACH ROW WHEN (NEW.status='approved'::public.task_status AND OLD.status IS DISTINCT FROM NEW.status) EXECUTE FUNCTION public.credit_approved_task_wallet();