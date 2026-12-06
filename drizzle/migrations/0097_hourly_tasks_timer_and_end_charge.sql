ALTER TABLE public.tasks
  ADD COLUMN pricing_type text NOT NULL DEFAULT 'fixed' CHECK (pricing_type IN ('fixed','hourly')),
  ADD COLUMN hourly_rate numeric,
  ADD COLUMN max_hours numeric,
  ADD COLUMN hours_worked numeric,
  ADD COLUMN hours_approved_at timestamptz,
  ADD COLUMN hourly_charge_status text CHECK (hourly_charge_status IN ('pending','processing','failed','paid')),
  ADD COLUMN hourly_charge_attempts integer NOT NULL DEFAULT 0;
ALTER TABLE public.tasks ADD CONSTRAINT tasks_hourly_fields CHECK (pricing_type='fixed' OR (hourly_rate > 0 AND max_hours > 0));

-- Saved card references (Whop member + payment method) used to charge approved hours. Backend only.
CREATE TABLE public.client_payment_methods(
  user_id uuid PRIMARY KEY,
  whop_member_id text NOT NULL,
  whop_payment_method_id text NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now());
GRANT ALL ON public.client_payment_methods TO service_role;
ALTER TABLE public.client_payment_methods ENABLE ROW LEVEL SECURITY;

-- Worker's start/stop timer on an hourly task.
CREATE TABLE public.task_time_entries(
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  task_id uuid NOT NULL REFERENCES public.tasks(id),
  worker_id uuid NOT NULL,
  started_at timestamptz NOT NULL DEFAULT now(),
  ended_at timestamptz,
  CHECK (ended_at IS NULL OR ended_at >= started_at));
CREATE INDEX task_time_entries_task_idx ON public.task_time_entries(task_id);
CREATE INDEX task_time_entries_worker_idx ON public.task_time_entries(worker_id);
CREATE UNIQUE INDEX task_time_entries_one_running ON public.task_time_entries(task_id) WHERE ended_at IS NULL;
GRANT SELECT ON public.task_time_entries TO authenticated;
GRANT ALL ON public.task_time_entries TO service_role;
ALTER TABLE public.task_time_entries ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Task parties and staff read timer entries" ON public.task_time_entries FOR SELECT TO authenticated
USING (worker_id=(select auth.uid()) OR (select public.is_admin()) OR EXISTS(SELECT 1 FROM public.tasks t WHERE t.id=task_id AND t.client_id=(select auth.uid())));
CREATE TRIGGER ring_task_time_entries AFTER INSERT OR UPDATE ON public.task_time_entries FOR EACH ROW EXECUTE FUNCTION public.ring_users('worker_id');

CREATE FUNCTION public.post_hourly_task(_title text, _description text, _category text, _rate numeric, _max_hours numeric, _deadline timestamptz, _tags text[] DEFAULT '{}', _urgent boolean DEFAULT false)
RETURNS public.tasks LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE uid uuid := (select auth.uid()); t public.tasks; cap numeric;
BEGIN
 IF uid IS NULL OR NOT EXISTS(SELECT 1 FROM public.user_roles WHERE user_id=uid AND role='client') THEN RAISE EXCEPTION 'Clients only'; END IF;
 IF EXISTS(SELECT 1 FROM public.profiles WHERE user_id=uid AND access_revoked) THEN RAISE EXCEPTION 'This account''s access has been revoked. Contact support.'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.profiles WHERE user_id=uid AND payment_method_on_file) THEN RAISE EXCEPTION 'Authorize a payment method before posting an hourly task'; END IF;
 IF length(btrim(coalesce(_title,''))) NOT BETWEEN 1 AND 140 OR length(btrim(coalesce(_description,''))) NOT BETWEEN 1 AND 5000 OR length(btrim(coalesce(_category,''))) NOT BETWEEN 1 AND 60 THEN RAISE EXCEPTION 'Complete all task details'; END IF;
 IF _rate IS NULL OR _rate::text IN ('NaN','Infinity','-Infinity') OR _rate < 4 OR _rate <> round(_rate,2) THEN RAISE EXCEPTION 'Enter an hourly rate of at least $4 with no more than two decimals'; END IF;
 IF _max_hours IS NULL OR _max_hours::text IN ('NaN','Infinity','-Infinity') OR _max_hours < 0.25 OR _max_hours <> round(_max_hours,2) THEN RAISE EXCEPTION 'Enter the maximum hours (at least 0.25)'; END IF;
 cap := round(_rate*_max_hours,2);
 IF cap >= 400 THEN RAISE EXCEPTION 'Hourly rate × maximum hours must stay under $400'; END IF;
 IF _deadline IS NULL OR _deadline <= now() THEN RAISE EXCEPTION 'Choose a future deadline'; END IF;
 IF cardinality(coalesce(_tags,'{}'))>20 OR EXISTS(SELECT 1 FROM unnest(coalesce(_tags,'{}')) tag WHERE tag IS NULL OR length(btrim(tag)) NOT BETWEEN 1 AND 60) THEN RAISE EXCEPTION 'Use at most 20 tags, each 1 to 60 characters'; END IF;
 -- price holds the highest possible amount until the client approves the hours.
 INSERT INTO public.tasks(client_id,title,description,category,min_price,max_price,price,approved_price,platform_fee,protection_fee,status,deadline,tags,urgent,pricing_type,hourly_rate,max_hours)
 VALUES(uid,btrim(_title),btrim(_description),btrim(_category),cap,cap,cap,cap,public.task_marketplace_fee(cap),0,'open',_deadline,coalesce(_tags,'{}'),
        public.task_is_urgent(_urgent,_deadline,now()),'hourly',_rate,_max_hours)
 RETURNING * INTO t;
 RETURN t;
END $$;

CREATE FUNCTION public.set_task_timer(_task_id uuid, _running boolean)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE uid uuid := (select auth.uid()); t public.tasks;
BEGIN
 SELECT * INTO t FROM public.tasks WHERE id=_task_id FOR UPDATE;
 IF NOT FOUND OR uid IS NULL OR t.locked_by IS DISTINCT FROM uid OR t.pricing_type<>'hourly' THEN RAISE EXCEPTION 'This is not your hourly task'; END IF;
 IF _running IS NULL THEN RAISE EXCEPTION 'Choose start or stop'; END IF;
 IF _running THEN
  IF t.status<>'locked' THEN RAISE EXCEPTION 'The timer runs only while the task is in progress'; END IF;
  INSERT INTO public.task_time_entries(task_id,worker_id) SELECT t.id, uid WHERE NOT EXISTS(SELECT 1 FROM public.task_time_entries WHERE task_id=t.id AND ended_at IS NULL);
 ELSE
  UPDATE public.task_time_entries SET ended_at=now() WHERE task_id=t.id AND ended_at IS NULL;
 END IF;
END $$;

CREATE FUNCTION public.report_task_hours(_task_id uuid, _hours numeric)
RETURNS public.tasks LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE uid uuid := (select auth.uid()); t public.tasks;
BEGIN
 SELECT * INTO t FROM public.tasks WHERE id=_task_id FOR UPDATE;
 IF NOT FOUND OR uid IS NULL OR t.locked_by IS DISTINCT FROM uid OR t.pricing_type<>'hourly' OR t.status<>'locked' THEN RAISE EXCEPTION 'This is not an hourly task in progress with you'; END IF;
 IF _hours IS NULL OR _hours::text IN ('NaN','Infinity','-Infinity') OR _hours <= 0 OR _hours <> round(_hours,2) THEN RAISE EXCEPTION 'Enter the hours you worked, with no more than two decimals'; END IF;
 IF _hours > t.max_hours THEN RAISE EXCEPTION 'The client set a maximum of % hours for this task', trim(to_char(t.max_hours,'FM999990.##'),'.'); END IF;
 IF round(t.hourly_rate*_hours,2) < 1 THEN RAISE EXCEPTION 'The hours are too few to bill'; END IF;
 UPDATE public.tasks SET hours_worked=_hours WHERE id=t.id RETURNING * INTO t;
 RETURN t;
END $$;

CREATE FUNCTION public.approve_hourly_hours(_task_id uuid)
RETURNS public.tasks LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE uid uuid := (select auth.uid()); t public.tasks; amt numeric;
BEGIN
 SELECT * INTO t FROM public.tasks WHERE id=_task_id AND client_id=uid FOR UPDATE;
 IF NOT FOUND OR t.pricing_type<>'hourly' THEN RAISE EXCEPTION 'This task is not awaiting your review'; END IF;
 IF t.hours_approved_at IS NOT NULL THEN RETURN t; END IF;
 IF t.status<>'submitted' OR t.hours_worked IS NULL THEN RAISE EXCEPTION 'This task is not awaiting your review'; END IF;
 amt := round(t.hourly_rate*t.hours_worked,2);
 UPDATE public.tasks SET price=amt, approved_price=amt, min_price=amt, max_price=amt, platform_fee=public.task_marketplace_fee(amt),
   hours_approved_at=now(), hourly_charge_status='pending' WHERE id=t.id RETURNING * INTO t;
 RETURN t;
END $$;

-- Backend only: claim the charge so two attempts never run at once.
CREATE FUNCTION public.begin_hourly_charge_internal(_task_id uuid, _client_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE t public.tasks; m public.client_payment_methods;
BEGIN
 SELECT * INTO t FROM public.tasks WHERE id=_task_id AND client_id=_client_id FOR UPDATE;
 IF NOT FOUND OR t.pricing_type<>'hourly' OR t.hours_approved_at IS NULL THEN RAISE EXCEPTION 'Approve the hours first'; END IF;
 IF t.hourly_charge_status='paid' THEN RETURN jsonb_build_object('state','paid'); END IF;
 IF t.hourly_charge_status='processing' THEN RETURN jsonb_build_object('state','processing'); END IF;
 SELECT * INTO m FROM public.client_payment_methods WHERE user_id=_client_id;
 IF NOT FOUND OR t.hourly_charge_status='failed' THEN
  -- No saved card reference, or the saved card was refused: the client pays on the payment page instead.
  RETURN jsonb_build_object('state','checkout','title',t.title,'total',t.price+coalesce(t.platform_fee,0));
 END IF;
 UPDATE public.tasks SET hourly_charge_status='processing', hourly_charge_attempts=hourly_charge_attempts+1 WHERE id=t.id RETURNING * INTO t;
 RETURN jsonb_build_object('state','charge','title',t.title,'total',t.price+coalesce(t.platform_fee,0),'attempt',t.hourly_charge_attempts,'member_id',m.whop_member_id,'payment_method_id',m.whop_payment_method_id);
END $$;

CREATE FUNCTION public.fail_hourly_charge_internal(_task_id uuid)
RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path TO '' AS $$
 UPDATE public.tasks SET hourly_charge_status='failed' WHERE id=_task_id AND pricing_type='hourly' AND hourly_charge_status IN ('pending','processing');
$$;

CREATE FUNCTION public.settle_hourly_task_internal(_task_id uuid, _amount numeric, _reference text)
RETURNS public.tasks LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE t public.tasks;
BEGIN
 IF _amount IS NULL OR _amount::text IN ('NaN','Infinity','-Infinity') OR _amount<=0 OR _reference IS NULL OR _reference !~ '^whop:pay_[A-Za-z0-9]+$' THEN RAISE EXCEPTION 'Valid Whop payment confirmation is required'; END IF;
 SELECT * INTO t FROM public.tasks WHERE id=_task_id FOR UPDATE;
 IF NOT FOUND OR t.pricing_type<>'hourly' OR t.hours_approved_at IS NULL THEN RAISE EXCEPTION 'Hourly task not found'; END IF;
 IF t.hourly_charge_status='paid' THEN RETURN t; END IF;
 IF _amount < t.price + coalesce(t.platform_fee,0) THEN RAISE EXCEPTION 'Paid amount is less than the amount owed'; END IF;
 UPDATE public.tasks SET paid_at=now(), payment_reference=_reference, hourly_charge_status='paid',
   status=CASE WHEN status='submitted' THEN 'approved'::public.task_status ELSE status END,
   dispute_deadline=CASE WHEN status='submitted' THEN now()+public.dispute_window() ELSE dispute_deadline END,
   revision_note=NULL
 WHERE id=t.id RETURNING * INTO t;
 RETURN t;
END $$;

CREATE FUNCTION public.hourly_task_rules() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
BEGIN
 IF NEW.pricing_type IS DISTINCT FROM OLD.pricing_type OR NEW.hourly_rate IS DISTINCT FROM OLD.hourly_rate OR NEW.max_hours IS DISTINCT FROM OLD.max_hours THEN RAISE EXCEPTION 'The pricing of a posted task cannot be changed'; END IF;
 IF NEW.pricing_type<>'hourly' THEN RETURN NEW; END IF;
 IF OLD.status='locked' AND NEW.status<>'locked' THEN
  UPDATE public.task_time_entries SET ended_at=now() WHERE task_id=NEW.id AND ended_at IS NULL;
 END IF;
 IF OLD.status='locked' AND NEW.status='submitted' AND NEW.hours_worked IS NULL THEN RAISE EXCEPTION 'Enter the hours you worked before submitting'; END IF;
 IF NEW.status='approved' AND OLD.status<>'approved' AND (NEW.paid_at IS NULL OR NEW.hourly_charge_status IS DISTINCT FROM 'paid') THEN
  RAISE EXCEPTION 'An hourly task is completed by approving the hours; it is approved once the payment for them is confirmed';
 END IF;
 IF OLD.hours_approved_at IS NOT NULL AND OLD.status='submitted' AND NEW.status='locked' THEN RAISE EXCEPTION 'The hours are already approved and the payment is being collected'; END IF;
 RETURN NEW;
END $$;
-- Named to run before credit_approved_task_wallet.
CREATE TRIGGER aa_hourly_task_rules BEFORE UPDATE ON public.tasks FOR EACH ROW EXECUTE FUNCTION public.hourly_task_rules();

REVOKE EXECUTE ON FUNCTION public.post_hourly_task(text,text,text,numeric,numeric,timestamptz,text[],boolean), public.set_task_timer(uuid,boolean), public.report_task_hours(uuid,numeric), public.approve_hourly_hours(uuid),
  public.begin_hourly_charge_internal(uuid,uuid), public.fail_hourly_charge_internal(uuid), public.settle_hourly_task_internal(uuid,numeric,text), public.hourly_task_rules() FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.post_hourly_task(text,text,text,numeric,numeric,timestamptz,text[],boolean), public.set_task_timer(uuid,boolean), public.report_task_hours(uuid,numeric), public.approve_hourly_hours(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.begin_hourly_charge_internal(uuid,uuid), public.fail_hourly_charge_internal(uuid), public.settle_hourly_task_internal(uuid,numeric,text) TO service_role;

-- Existing rules learn about hourly tasks.
DO $$
DECLARE d text; x text; y text;
BEGIN
 d := pg_get_functiondef('public.lock_task_to_worker_internal(uuid,uuid)'::regprocedure);
 x := 'IF t.paid_at IS NULL OR t.payment_reference IS NULL THEN RAISE EXCEPTION ''Payment must be confirmed before work starts''; END IF;';
 y := 'IF t.pricing_type=''hourly'' THEN IF NOT EXISTS(SELECT 1 FROM public.profiles WHERE user_id=t.client_id AND payment_method_on_file) THEN RAISE EXCEPTION ''Authorize a payment method before accepting a worker''; END IF; ELSIF t.paid_at IS NULL OR t.payment_reference IS NULL THEN RAISE EXCEPTION ''Payment must be confirmed before work starts''; END IF;';
 IF position(x in d)=0 THEN RAISE EXCEPTION 'lock payment check not found'; END IF;
 EXECUTE replace(d,x,y);

 d := pg_get_functiondef('public.cancellation_terms_internal(uuid)'::regprocedure);
 x := 'IF t.status=''payment_due'' AND t.locked_by IS NULL THEN';
 y := 'IF (t.status=''payment_due'' OR (t.pricing_type=''hourly'' AND t.status=''open'')) AND t.locked_by IS NULL THEN';
 IF position(x in d)=0 THEN RAISE EXCEPTION 'cancellation unpaid check not found'; END IF;
 d := replace(d,x,y);
 x := '''reason'',''Task must be funded''';
 y := '''reason'',CASE WHEN t.pricing_type=''hourly'' THEN ''An hourly task with a worker assigned cannot be cancelled. Approve the hours or raise a dispute.'' ELSE ''Task must be funded'' END';
 IF position(x in d)=0 THEN RAISE EXCEPTION 'cancellation reason not found'; END IF;
 EXECUTE replace(d,x,y);

 d := pg_get_functiondef('public.auto_approve_overdue_submissions()'::regprocedure);
 x := 'WHERE t.status=''submitted''::public.task_status AND t.locked_by IS NOT NULL';
 y := 'WHERE t.status=''submitted''::public.task_status AND t.pricing_type=''fixed'' AND t.locked_by IS NOT NULL';
 IF position(x in d)=0 THEN RAISE EXCEPTION 'auto approve filter not found'; END IF;
 EXECUTE replace(d,x,y);

 d := pg_get_functiondef('public.open_task_board(boolean)'::regprocedure);
 x := '''is_funded'',t.paid_at IS NOT NULL,';
 y := '''is_funded'',t.paid_at IS NOT NULL,''pricing_type'',t.pricing_type,''hourly_rate'',t.hourly_rate,''max_hours'',t.max_hours,';
 IF position(x in d)=0 THEN RAISE EXCEPTION 'board funded field not found'; END IF;
 EXECUTE replace(d,x,y);
END $$;