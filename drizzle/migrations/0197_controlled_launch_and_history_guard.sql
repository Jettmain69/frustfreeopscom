-- Turning money_enabled on is not a public launch: it opens only the listed accounts until launch_mode is set to 'public'.
ALTER TABLE public.whop_production_control
 ADD COLUMN launch_mode text NOT NULL DEFAULT 'controlled' CHECK(launch_mode IN('controlled','public')),
 ADD COLUMN test_accounts uuid[] NOT NULL DEFAULT '{}',
 ADD COLUMN test_until timestamptz,
 ADD COLUMN test_max_payment numeric CHECK(test_max_payment IS NULL OR test_max_payment>0);
CREATE FUNCTION public.money_start_allowed(_user uuid,_amount numeric DEFAULT NULL) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT public.live_money_enabled() AND EXISTS(SELECT FROM public.whop_production_control c WHERE c.singleton AND (c.launch_mode='public'
  OR (_user=ANY(c.test_accounts) AND now()<c.test_until AND (_amount IS NULL OR _amount<=c.test_max_payment))))
$$;
REVOKE ALL ON FUNCTION public.money_start_allowed(uuid,numeric) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.money_start_allowed(uuid,numeric) TO service_role;
-- One rule keeps pre-launch projects out of every feed, reminder and work flow, instead of a filter in each of them.
CREATE FUNCTION public.guard_historical_task_state() RETURNS trigger LANGUAGE plpgsql SET search_path='' AS $$ BEGIN
 IF NEW.financial_environment<>'live' AND NEW.status IS DISTINCT FROM OLD.status AND NEW.status::text NOT IN('approved','resolved','disputed','cancelled','cancelled_fee_charged','declined','taken_down','assignment_ended') THEN
  RAISE EXCEPTION 'This project is from before launch and cannot be made active again. Post a new project instead.';
 END IF;
 RETURN NEW; END $$;
REVOKE ALL ON FUNCTION public.guard_historical_task_state() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER ab_historical_task_state BEFORE UPDATE OF status ON public.tasks FOR EACH ROW EXECUTE FUNCTION public.guard_historical_task_state();