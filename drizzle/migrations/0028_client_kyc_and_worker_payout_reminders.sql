CREATE OR REPLACE FUNCTION public.start_task_negotiation(_task_id uuid) RETURNS public.task_negotiations LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE t public.tasks; n public.task_negotiations; uid uuid := (select auth.uid());
BEGIN
 IF uid IS NULL OR NOT EXISTS(SELECT 1 FROM public.user_roles WHERE user_id=uid AND role='worker') THEN RAISE EXCEPTION 'Only workers can express interest'; END IF;
 PERFORM public.release_expired_locks();
 SELECT * INTO t FROM public.tasks WHERE id=_task_id FOR UPDATE;
 IF NOT FOUND OR t.status<>'open' OR t.active_negotiation_id IS NOT NULL THEN RAISE EXCEPTION 'This task is already in negotiation or unavailable'; END IF;
 IF t.client_id=uid THEN RAISE EXCEPTION 'You cannot negotiate your own task'; END IF;
 IF t.deadline IS NOT NULL AND t.deadline<=now() THEN RAISE EXCEPTION 'The task deadline has passed'; END IF;
 IF EXISTS(SELECT 1 FROM public.task_negotiations WHERE task_id=_task_id AND worker_id=uid AND status='declined') THEN RAISE EXCEPTION 'The client has declined your interest in this task'; END IF;
 INSERT INTO public.task_negotiations(task_id,worker_id,client_id) VALUES(t.id,uid,t.client_id) RETURNING * INTO n;
 UPDATE public.tasks SET active_negotiation_id=n.id WHERE id=t.id;
 RETURN n;
END; $$;

CREATE OR REPLACE FUNCTION public.request_withdrawal(_amount numeric) RETURNS public.payout_requests LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE p public.profiles; result public.payout_requests;
BEGIN
 IF (select auth.uid()) IS NULL OR NOT EXISTS(SELECT 1 FROM public.user_roles WHERE user_id=(select auth.uid()) AND role='worker') THEN RAISE EXCEPTION 'Workers only'; END IF;
 IF _amount IS NULL OR _amount::text IN ('NaN','Infinity','-Infinity') OR _amount <= 0 OR _amount <> round(_amount,2) THEN RAISE EXCEPTION 'Enter a positive amount with no more than two decimals'; END IF;
 SELECT * INTO p FROM public.profiles WHERE user_id=(select auth.uid()) FOR UPDATE;
 IF NOT FOUND OR p.whop_account_id IS NULL OR p.whop_verification_status <> 'approved' THEN RAISE EXCEPTION 'Complete payout verification before withdrawing funds'; END IF;
 IF _amount > p.wallet_balance THEN RAISE EXCEPTION 'Amount exceeds your available balance'; END IF;
 UPDATE public.profiles SET wallet_balance=wallet_balance-_amount WHERE user_id=p.user_id;
 INSERT INTO public.payout_requests(worker_id,amount,payout_preference) VALUES(p.user_id,_amount,p.payout_preference) RETURNING * INTO result;
 RETURN result;
END; $$;

CREATE FUNCTION public.require_client_kyc() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE user_id=NEW.client_id AND whop_account_id IS NOT NULL AND whop_verification_status='approved') THEN
  RAISE EXCEPTION 'Complete identity verification before posting a task';
 END IF;
 RETURN NEW;
END; $$;
REVOKE ALL ON FUNCTION public.require_client_kyc() FROM public, anon, authenticated;
CREATE TRIGGER require_client_kyc BEFORE INSERT ON public.tasks FOR EACH ROW EXECUTE FUNCTION public.require_client_kyc();

CREATE TABLE public.verification_reminders (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 user_id uuid NOT NULL REFERENCES public.profiles(user_id),
 reminder_date date NOT NULL DEFAULT (now() AT TIME ZONE 'UTC')::date,
 body text NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(),
 read_at timestamptz,
 UNIQUE (user_id, reminder_date)
);
GRANT SELECT ON public.verification_reminders TO authenticated;
GRANT ALL ON public.verification_reminders TO service_role;
ALTER TABLE public.verification_reminders ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users read own verification reminders" ON public.verification_reminders FOR SELECT TO authenticated USING (user_id = (select auth.uid()));

CREATE FUNCTION public.sync_verification_reminder() RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE uid uuid := (select auth.uid());
BEGIN
 IF uid IS NULL OR NOT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id=uid AND role='worker') THEN RETURN; END IF;
 IF EXISTS (SELECT 1 FROM public.profiles WHERE user_id=uid AND whop_account_id IS NOT NULL AND whop_verification_status='approved') THEN RETURN; END IF;
 INSERT INTO public.verification_reminders(user_id, body) VALUES (uid, 'Complete payout verification to stay eligible for your next payout.') ON CONFLICT (user_id, reminder_date) DO NOTHING;
END; $$;
CREATE FUNCTION public.mark_verification_reminder_read(_id uuid) RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path='' AS $$
 UPDATE public.verification_reminders SET read_at=now() WHERE id=_id AND user_id=(select auth.uid()) AND read_at IS NULL;
$$;
REVOKE EXECUTE ON FUNCTION public.sync_verification_reminder(), public.mark_verification_reminder_read(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.sync_verification_reminder(), public.mark_verification_reminder_read(uuid) TO authenticated, service_role;