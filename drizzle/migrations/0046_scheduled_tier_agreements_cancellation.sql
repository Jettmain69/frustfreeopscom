-- Columns
ALTER TABLE public.tasks
  ADD COLUMN pricing_tier text GENERATED ALWAYS AS (CASE WHEN max_price IS NOT NULL AND max_price < 400 THEN 'standard' ELSE 'scheduled' END) STORED,
  ADD COLUMN project_protection boolean NOT NULL DEFAULT false,
  ADD COLUMN protection_fee numeric,
  ADD COLUMN cancelled_at timestamptz,
  ADD COLUMN cancellation_fee numeric,
  ADD COLUMN refund_amount numeric;

ALTER TABLE public.tasks DROP CONSTRAINT tasks_approved_budget;
ALTER TABLE public.tasks ADD CONSTRAINT tasks_approved_budget CHECK (min_price IS NULL OR approved_price IS NULL OR max_price >= 400 OR (approved_price >= min_price AND approved_price <= max_price AND approved_price = round(approved_price,2) AND approved_price::text <> ALL (ARRAY['NaN','Infinity','-Infinity'])));

ALTER TABLE public.worker_notifications DROP CONSTRAINT worker_notifications_kind_check;
ALTER TABLE public.worker_notifications ADD CONSTRAINT worker_notifications_kind_check CHECK (kind = ANY (ARRAY['premium_match','premium_selected','direct_selected','deadline_half','deadline_24h','deadline_2h','call_booked','budget_proposed','agreement_ready']));

-- Time slots
CREATE TABLE public.task_time_slots (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  task_id uuid NOT NULL REFERENCES public.tasks(id),
  starts_at timestamptz NOT NULL,
  timezone text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX task_time_slots_task_idx ON public.task_time_slots(task_id, starts_at);
GRANT SELECT ON public.task_time_slots TO authenticated;
GRANT ALL ON public.task_time_slots TO service_role;
ALTER TABLE public.task_time_slots ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Task clients and admins read slots" ON public.task_time_slots FOR SELECT TO authenticated
 USING (task_id IN (SELECT id FROM public.tasks WHERE client_id=(select auth.uid())) OR (select public.is_admin()));

-- Scheduled calls
CREATE TABLE public.scheduled_calls (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  task_id uuid NOT NULL REFERENCES public.tasks(id),
  client_id uuid NOT NULL REFERENCES public.profiles(user_id),
  worker_id uuid NOT NULL REFERENCES public.profiles(user_id),
  slot_id uuid,
  scheduled_at timestamptz NOT NULL,
  timezone text NOT NULL,
  status text NOT NULL DEFAULT 'booked' CHECK (status IN ('booked','completed','cancelled')),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX scheduled_calls_one_active ON public.scheduled_calls(task_id) WHERE status IN ('booked','completed');
CREATE INDEX scheduled_calls_client_idx ON public.scheduled_calls(client_id);
CREATE INDEX scheduled_calls_worker_idx ON public.scheduled_calls(worker_id);
GRANT SELECT ON public.scheduled_calls TO authenticated;
GRANT ALL ON public.scheduled_calls TO service_role;
ALTER TABLE public.scheduled_calls ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Call participants and admins read calls" ON public.scheduled_calls FOR SELECT TO authenticated
 USING (client_id=(select auth.uid()) OR worker_id=(select auth.uid()) OR (select public.is_admin()));

-- Budget proposals
CREATE TABLE public.task_budget_proposals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  task_id uuid NOT NULL REFERENCES public.tasks(id),
  call_id uuid NOT NULL REFERENCES public.scheduled_calls(id),
  client_id uuid NOT NULL,
  worker_id uuid NOT NULL,
  proposed_by uuid NOT NULL,
  amount numeric NOT NULL CHECK (amount > 0 AND amount = round(amount,2)),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','confirmed','superseded')),
  created_at timestamptz NOT NULL DEFAULT now(),
  decided_at timestamptz
);
CREATE INDEX task_budget_proposals_task_idx ON public.task_budget_proposals(task_id, created_at DESC);
CREATE INDEX task_budget_proposals_call_idx ON public.task_budget_proposals(call_id);
CREATE INDEX task_budget_proposals_client_idx ON public.task_budget_proposals(client_id);
CREATE INDEX task_budget_proposals_worker_idx ON public.task_budget_proposals(worker_id);
GRANT SELECT ON public.task_budget_proposals TO authenticated;
GRANT ALL ON public.task_budget_proposals TO service_role;
ALTER TABLE public.task_budget_proposals ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Participants and admins read proposals" ON public.task_budget_proposals FOR SELECT TO authenticated
 USING (client_id=(select auth.uid()) OR worker_id=(select auth.uid()) OR (select public.is_admin()));

-- Project agreements
CREATE TABLE public.task_agreements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  task_id uuid NOT NULL REFERENCES public.tasks(id),
  client_id uuid NOT NULL REFERENCES public.profiles(user_id),
  worker_id uuid NOT NULL REFERENCES public.profiles(user_id),
  source text NOT NULL CHECK (source IN ('standard','rated_selection','scheduled')),
  title text NOT NULL,
  description text NOT NULL,
  price numeric NOT NULL,
  deadline timestamptz,
  client_name text NOT NULL,
  worker_name text NOT NULL,
  client_agreed_at timestamptz,
  worker_agreed_at timestamptz,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','accepted','declined')),
  declined_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  decided_at timestamptz
);
CREATE UNIQUE INDEX task_agreements_one_pending ON public.task_agreements(task_id) WHERE status='pending';
CREATE INDEX task_agreements_client_idx ON public.task_agreements(client_id, created_at DESC);
CREATE INDEX task_agreements_worker_idx ON public.task_agreements(worker_id, created_at DESC);
GRANT SELECT ON public.task_agreements TO authenticated;
GRANT ALL ON public.task_agreements TO service_role;
ALTER TABLE public.task_agreements ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Parties and admins read agreements" ON public.task_agreements FOR SELECT TO authenticated
 USING (client_id=(select auth.uid()) OR worker_id=(select auth.uid()) OR (select public.is_admin()));

-- Helpers
CREATE OR REPLACE FUNCTION public.task_protection_fee(_price numeric, _protected boolean)
RETURNS numeric LANGUAGE sql IMMUTABLE SET search_path TO '' AS $$ SELECT CASE WHEN _protected THEN round(_price*0.03,2) ELSE 0 END $$;

CREATE OR REPLACE FUNCTION public.task_amount_due(_task_id uuid)
RETURNS numeric LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO '' AS $$
 SELECT round(coalesce(approved_price,0)+coalesce(platform_fee,0)+coalesce(protection_fee,0),2) FROM public.tasks WHERE id=_task_id $$;
REVOKE EXECUTE ON FUNCTION public.task_amount_due(uuid) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.task_amount_due(uuid) TO service_role;

-- Creates a pending agreement and moves the task to agreement_pending (caller holds the task row lock)
CREATE OR REPLACE FUNCTION public.create_task_agreement_internal(_task_id uuid, _worker_id uuid, _source text)
RETURNS public.task_agreements LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE t public.tasks; a public.task_agreements;
BEGIN
 SELECT * INTO t FROM public.tasks WHERE id=_task_id;
 INSERT INTO public.task_agreements(task_id,client_id,worker_id,source,title,description,price,deadline,client_name,worker_name)
 SELECT t.id,t.client_id,_worker_id,_source,t.title,t.description,coalesce(t.approved_price,t.price),t.deadline,
  coalesce(NULLIF(c.business_name,''),c.name),w.name
 FROM public.profiles c, public.profiles w WHERE c.user_id=t.client_id AND w.user_id=_worker_id RETURNING * INTO a;
 UPDATE public.tasks SET status='agreement_pending', active_negotiation_id=NULL WHERE id=t.id;
 INSERT INTO public.worker_notifications(worker_id,task_id,kind,title,body) VALUES
  (_worker_id,t.id,'agreement_ready',t.title,'Review and agree to the project agreement to start this task.'),
  (t.client_id,t.id,'agreement_ready',t.title,'Review and agree to the project agreement to start this task.')
 ON CONFLICT(worker_id,task_id,kind) DO UPDATE SET read_at=NULL, created_at=now();
 RETURN a;
END $$;
REVOKE EXECUTE ON FUNCTION public.create_task_agreement_internal(uuid,uuid,text) FROM public, anon, authenticated;

-- Standard negotiation acceptance now leads to the agreement step
CREATE OR REPLACE FUNCTION public.decide_task_negotiation(_negotiation_id uuid, _accept boolean)
 RETURNS tasks LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $function$
DECLARE t public.tasks; n public.task_negotiations;
BEGIN
 SELECT t0.* INTO t FROM public.tasks t0 JOIN public.task_negotiations n0 ON n0.task_id=t0.id WHERE n0.id=_negotiation_id FOR UPDATE OF t0;
 IF NOT FOUND OR (select auth.uid()) IS NULL OR t.client_id<>(select auth.uid()) OR NOT EXISTS(SELECT 1 FROM public.user_roles WHERE user_id=(select auth.uid()) AND role='client') THEN RAISE EXCEPTION 'Only the task client can decide'; END IF;
 SELECT * INTO n FROM public.task_negotiations WHERE id=_negotiation_id FOR UPDATE;
 IF n.status<>'active' OR t.active_negotiation_id IS DISTINCT FROM n.id OR t.status<>'open' THEN RAISE EXCEPTION 'This negotiation is no longer active'; END IF;
 IF _accept IS NULL THEN RAISE EXCEPTION 'Choose accept or decline'; END IF;
 IF _accept THEN
  IF NOT EXISTS(SELECT 1 FROM public.profiles p JOIN public.user_roles r ON r.user_id=p.user_id WHERE p.user_id=n.worker_id AND public.worker_payout_verified(p.user_id) AND r.role='worker') THEN RAISE EXCEPTION 'Worker identity verification is required'; END IF;
  IF t.deadline IS NOT NULL AND t.deadline<=now() THEN RAISE EXCEPTION 'The task deadline has passed; decline this worker'; END IF;
 END IF;
 UPDATE public.task_negotiations SET status=CASE WHEN _accept THEN 'accepted' ELSE 'declined' END,decided_at=now() WHERE id=n.id;
 IF _accept THEN
  PERFORM public.create_task_agreement_internal(t.id, n.worker_id, 'standard');
 ELSE
  UPDATE public.tasks SET active_negotiation_id=NULL WHERE id=t.id;
 END IF;
 SELECT * INTO t FROM public.tasks WHERE id=t.id;
 RETURN t;
END; $function$;

CREATE OR REPLACE FUNCTION public.select_rated_worker(_task_id uuid, _worker_id uuid)
 RETURNS tasks LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $function$
DECLARE t public.tasks;
BEGIN
 IF (select auth.uid()) IS NULL OR public.current_plan()<>'pro' OR NOT EXISTS(SELECT 1 FROM public.user_roles WHERE user_id=(select auth.uid()) AND role='client') THEN RAISE EXCEPTION 'Pro clients only'; END IF;
 SELECT * INTO t FROM public.tasks WHERE id=_task_id FOR UPDATE;
 IF NOT FOUND OR t.client_id<>(select auth.uid()) THEN RAISE EXCEPTION 'Select one of your own tasks'; END IF;
 IF t.status<>'open' OR t.approved_price IS NULL OR t.locked_by IS NOT NULL OR t.active_negotiation_id IS NOT NULL THEN RAISE EXCEPTION 'Task is not available for direct selection'; END IF;
 IF t.deadline IS NOT NULL AND t.deadline<=now() THEN RAISE EXCEPTION 'The task deadline has passed'; END IF;
 IF _worker_id=t.client_id OR NOT EXISTS(SELECT 1 FROM public.profiles p JOIN public.user_roles r ON r.user_id=p.user_id WHERE p.user_id=_worker_id AND r.role='worker' AND public.worker_payout_verified(p.user_id)) THEN RAISE EXCEPTION 'Select an identity-verified worker'; END IF;
 UPDATE public.tasks SET premium_selected_worker_id=_worker_id WHERE id=t.id;
 PERFORM public.create_task_agreement_internal(t.id, _worker_id, 'rated_selection');
 SELECT * INTO t FROM public.tasks WHERE id=t.id;
 RETURN t;
END $function$;

-- Agreement response
CREATE OR REPLACE FUNCTION public.respond_task_agreement(_agreement_id uuid, _agree boolean)
RETURNS public.task_agreements LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE uid uuid := (select auth.uid()); a public.task_agreements; t public.tasks;
BEGIN
 IF uid IS NULL OR _agree IS NULL THEN RAISE EXCEPTION 'Sign in and choose agree or decline'; END IF;
 SELECT * INTO a FROM public.task_agreements WHERE id=_agreement_id;
 IF NOT FOUND OR uid NOT IN (a.client_id,a.worker_id) THEN RAISE EXCEPTION 'Agreement not found'; END IF;
 SELECT * INTO t FROM public.tasks WHERE id=a.task_id FOR UPDATE;
 SELECT * INTO a FROM public.task_agreements WHERE id=_agreement_id FOR UPDATE;
 IF a.status<>'pending' OR t.status<>'agreement_pending' THEN RAISE EXCEPTION 'This agreement is no longer pending'; END IF;
 IF NOT _agree THEN
  UPDATE public.task_agreements SET status='declined',declined_by=uid,decided_at=now() WHERE id=a.id RETURNING * INTO a;
  UPDATE public.tasks SET status='open',premium_selected_worker_id=NULL,locked_by=NULL,locked_at=NULL,lock_expires_at=NULL WHERE id=t.id;
  RETURN a;
 END IF;
 IF uid=a.client_id THEN UPDATE public.task_agreements SET client_agreed_at=coalesce(client_agreed_at,now()) WHERE id=a.id RETURNING * INTO a;
 ELSE UPDATE public.task_agreements SET worker_agreed_at=coalesce(worker_agreed_at,now()) WHERE id=a.id RETURNING * INTO a; END IF;
 IF a.client_agreed_at IS NOT NULL AND a.worker_agreed_at IS NOT NULL THEN
  IF NOT public.worker_payout_verified(a.worker_id) THEN RAISE EXCEPTION 'Worker payout verification is required'; END IF;
  UPDATE public.task_agreements SET status='accepted',decided_at=now() WHERE id=a.id RETURNING * INTO a;
  UPDATE public.tasks SET status='locked',locked_by=a.worker_id,locked_at=now(),
   lock_expires_at=CASE WHEN a.source='scheduled' AND t.deadline>now()+interval '24 hours' THEN t.deadline
                        ELSE now()+CASE WHEN t.price<20 THEN interval '2 hours' ELSE interval '24 hours' END END
  WHERE id=t.id;
  INSERT INTO public.worker_notifications(worker_id,task_id,kind,title,body) VALUES(a.worker_id,t.id,'direct_selected',t.title,'Both parties agreed. The task is locked to you and your work timer has started.') ON CONFLICT(worker_id,task_id,kind) DO NOTHING;
 END IF;
 RETURN a;
END $$;
REVOKE EXECUTE ON FUNCTION public.respond_task_agreement(uuid,boolean) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.respond_task_agreement(uuid,boolean) TO authenticated;

-- Pricing approval stores the protection fee
CREATE OR REPLACE FUNCTION public.admin_review_task_pricing(_task_id uuid, _action text, _approved_price numeric DEFAULT NULL::numeric, _comment text DEFAULT NULL::text)
 RETURNS tasks LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $function$
DECLARE t public.tasks; result public.tasks; note text := NULLIF(btrim(_comment),'');
BEGIN
 IF (select auth.uid()) IS NULL OR NOT (select public.is_admin()) THEN RAISE EXCEPTION 'Admins only'; END IF;
 SELECT * INTO t FROM public.tasks WHERE id=_task_id FOR UPDATE;
 IF NOT FOUND OR t.status<>'pending_price_review' THEN RAISE EXCEPTION 'This task is no longer awaiting pricing review'; END IF;
 IF _action NOT IN ('approve','revision','decline') OR _action IS NULL THEN RAISE EXCEPTION 'Choose approve, revision or decline'; END IF;
 IF length(note)>2000 THEN RAISE EXCEPTION 'Comment must be at most 2000 characters'; END IF;
 IF _action IN ('revision','decline') AND note IS NULL THEN RAISE EXCEPTION 'A comment or reason is required'; END IF;
 IF _action='approve' AND (_approved_price IS NULL OR _approved_price::text IN ('NaN','Infinity','-Infinity') OR _approved_price<t.min_price OR _approved_price>t.max_price OR _approved_price<>round(_approved_price,2)) THEN RAISE EXCEPTION 'Approved price must be within the budget range with no more than two decimals'; END IF;
 UPDATE public.tasks SET status=CASE _action WHEN 'approve' THEN 'payment_due'::public.task_status WHEN 'revision' THEN 'needs_client_revision'::public.task_status ELSE 'declined'::public.task_status END,
  approved_price=CASE WHEN _action='approve' THEN _approved_price ELSE NULL END,
  platform_fee=CASE WHEN _action='approve' THEN public.task_marketplace_fee(_approved_price) ELSE NULL END,
  protection_fee=CASE WHEN _action='approve' THEN public.task_protection_fee(_approved_price,t.project_protection) ELSE NULL END,
  price=CASE WHEN _action='approve' THEN _approved_price ELSE price END,
  pricing_review_comment=note,pricing_reviewed_by=(select auth.uid()),pricing_reviewed_at=now() WHERE id=t.id RETURNING * INTO result;
 RETURN result;
END; $function$;

-- Payment confirmation: scheduled tasks with a completed call go to the agreement step
CREATE OR REPLACE FUNCTION public.confirm_task_payment_internal(_task_id uuid, _amount numeric, _reference text, _actor uuid)
 RETURNS tasks LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $function$
DECLARE t public.tasks; result public.tasks; c public.scheduled_calls;
BEGIN
 SELECT * INTO t FROM public.tasks WHERE id=_task_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Task not found'; END IF;
 IF t.status<>'payment_due' THEN
   IF t.paid_at IS NOT NULL THEN RETURN t; END IF;
   RAISE EXCEPTION 'This task is not awaiting payment';
 END IF;
 IF _amount IS NOT NULL AND _amount < t.approved_price + coalesce(t.platform_fee,0) + coalesce(t.protection_fee,0) THEN RAISE EXCEPTION 'Paid amount is less than the amount owed'; END IF;
 UPDATE public.tasks SET status='open', paid_at=now(), payment_reference=_reference, payment_confirmed_by=_actor WHERE id=t.id RETURNING * INTO result;
 SELECT * INTO c FROM public.scheduled_calls WHERE task_id=t.id AND status='completed' ORDER BY created_at DESC LIMIT 1;
 IF FOUND THEN
   PERFORM public.create_task_agreement_internal(t.id, c.worker_id, 'scheduled');
   SELECT * INTO result FROM public.tasks WHERE id=t.id;
 END IF;
 RETURN result;
END $function$;

-- Posting with tiers and protection
DROP FUNCTION public.submit_task_placement(text,text,text,numeric,numeric,timestamptz,boolean,text[],uuid);
CREATE FUNCTION public.submit_task_placement(_title text, _description text, _category text, _min_price numeric, _max_price numeric, _deadline timestamptz, _premium boolean DEFAULT false, _tags text[] DEFAULT '{}'::text[], _task_id uuid DEFAULT NULL::uuid, _project_protection boolean DEFAULT false)
 RETURNS tasks LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $function$
DECLARE t public.tasks; uid uuid := (select auth.uid());
BEGIN
 IF _premium THEN RAISE EXCEPTION 'Premium placement is retired. Pro clients can select rated workers.'; END IF;
 IF cardinality(coalesce(_tags,'{}'))>20 OR EXISTS(SELECT 1 FROM unnest(_tags) tag WHERE tag IS NULL OR length(btrim(tag)) NOT BETWEEN 1 AND 60) THEN RAISE EXCEPTION 'Use at most 20 tags, each 1 to 60 characters'; END IF;
 IF (_min_price IS NULL) <> (_max_price IS NULL) THEN RAISE EXCEPTION 'Enter both a minimum and maximum budget, or leave both empty'; END IF;
 IF _max_price IS NOT NULL AND _max_price < 400 THEN
   t:=public.submit_task_for_pricing(_title,_description,_category,_min_price,_max_price,_deadline,_task_id);
 ELSE
   PERFORM 1 FROM public.profiles WHERE user_id=uid FOR UPDATE;
   IF uid IS NULL OR NOT EXISTS(SELECT 1 FROM public.user_roles WHERE user_id=uid AND role='client') THEN RAISE EXCEPTION 'Clients only'; END IF;
   IF public.current_plan()='free' AND (public.client_plan_usage()->>'active_count')::integer >= (public.plan_config()->>'client_monthly_limit')::integer THEN RAISE EXCEPTION 'Free plan active-task limit reached. Complete a task or upgrade to Pro.'; END IF;
   IF _min_price IS NOT NULL AND (_min_price::text IN ('NaN','Infinity','-Infinity') OR _max_price::text IN ('NaN','Infinity','-Infinity') OR _min_price<=0 OR _min_price>=_max_price OR _min_price<>round(_min_price,2) OR _max_price<>round(_max_price,2)) THEN RAISE EXCEPTION 'Enter positive USD amounts with minimum less than maximum and no more than two decimals'; END IF;
   IF _deadline IS NULL OR _title IS NULL OR _description IS NULL OR _category IS NULL THEN RAISE EXCEPTION 'Complete all task details'; END IF;
   IF _task_id IS NULL THEN
     INSERT INTO public.tasks(client_id,title,description,category,min_price,max_price,price,status,deadline) VALUES(uid,btrim(_title),btrim(_description),_category,_min_price,_max_price,1,'scheduling_open',_deadline) RETURNING * INTO t;
   ELSE
     UPDATE public.tasks SET title=btrim(_title),description=btrim(_description),category=_category,min_price=_min_price,max_price=_max_price,approved_price=NULL,price=1,status='scheduling_open',deadline=_deadline,pricing_review_comment=NULL,pricing_reviewed_by=NULL,pricing_reviewed_at=NULL WHERE id=_task_id AND client_id=uid AND status='needs_client_revision' RETURNING * INTO t;
     IF NOT FOUND THEN RAISE EXCEPTION 'Only your returned tasks can be edited and resubmitted'; END IF;
   END IF;
 END IF;
 UPDATE public.tasks SET premium=false,is_premium=false,tags=coalesce(_tags,'{}'),project_protection=coalesce(_project_protection,false) WHERE id=t.id RETURNING * INTO t;
 RETURN t;
END $function$;
REVOKE EXECUTE ON FUNCTION public.submit_task_placement(text,text,text,numeric,numeric,timestamptz,boolean,text[],uuid,boolean) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.submit_task_placement(text,text,text,numeric,numeric,timestamptz,boolean,text[],uuid,boolean) TO authenticated;

CREATE OR REPLACE FUNCTION public.require_client_kyc()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $function$
BEGIN
 IF (TG_OP='INSERT' OR NEW.status IN ('pending_price_review','scheduling_open')) AND NOT EXISTS(SELECT 1 FROM public.profiles WHERE user_id=NEW.client_id AND length(btrim(coalesce(business_name,''))) BETWEEN 2 AND 120 AND length(btrim(coalesce(typical_needs,''))) BETWEEN 3 AND 1000) THEN RAISE EXCEPTION 'Complete profile setup before posting a task'; END IF;
 RETURN NEW;
END $function$;

-- Active-task counting includes the new active stages
CREATE OR REPLACE FUNCTION public.client_plan_usage()
 RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO '' AS $function$
BEGIN
 IF (select auth.uid()) IS NULL OR NOT EXISTS(SELECT 1 FROM public.user_roles WHERE user_id=(select auth.uid()) AND role='client') THEN RAISE EXCEPTION 'Clients only'; END IF;
 RETURN jsonb_build_object('plan',public.current_plan(),'active_count',(SELECT count(*) FROM public.tasks WHERE client_id=(select auth.uid()) AND created_at>=public.plan_month()::timestamp AT TIME ZONE 'UTC' AND created_at<(public.plan_month()+interval '1 month')::timestamp AT TIME ZONE 'UTC' AND status::text IN ('payment_due','open','locked','scheduling_open','agreement_pending')),'config',public.plan_config());
END $function$;

CREATE OR REPLACE FUNCTION public.enforce_client_plan_limit()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $function$
DECLARE p public.profiles; increasing boolean := false; start_date timestamptz := public.plan_month()::timestamp AT TIME ZONE 'UTC'; active text[] := ARRAY['payment_due','open','locked','scheduling_open','agreement_pending'];
BEGIN
 IF NEW.created_at<start_date OR NEW.created_at>=start_date+interval '1 month' OR NOT (NEW.status::text = ANY(active)) THEN RETURN NEW; END IF;
 IF TG_OP='INSERT' THEN increasing:=true; ELSE increasing:=NOT (OLD.status::text = ANY(active)) OR OLD.client_id IS DISTINCT FROM NEW.client_id OR OLD.created_at<start_date OR OLD.created_at>=start_date+interval '1 month'; END IF;
 IF NOT increasing THEN RETURN NEW; END IF;
 SELECT * INTO p FROM public.profiles WHERE user_id=NEW.client_id FOR UPDATE;
 IF p.plan='free' AND (SELECT count(*) FROM public.tasks WHERE client_id=NEW.client_id AND id<>NEW.id AND created_at>=start_date AND created_at<start_date+interval '1 month' AND status::text = ANY(active)) >= (public.plan_config()->>'client_monthly_limit')::integer THEN RAISE EXCEPTION 'Free plan allows 3 active tasks posted this calendar month. Complete a task or upgrade to Pro.'; END IF;
 RETURN NEW;
END $function$;

CREATE OR REPLACE FUNCTION public.admin_revenue_overview()
 RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO '' AS $function$
DECLARE n timestamptz := now(); r jsonb := '{}'::jsonb; k text; s timestamptz;
BEGIN
  IF NOT public.is_admin() THEN RAISE EXCEPTION 'Admins only'; END IF;
  FOREACH k IN ARRAY ARRAY['today','week','month','year','all'] LOOP
    s := CASE k WHEN 'today' THEN date_trunc('day', n AT TIME ZONE 'UTC') AT TIME ZONE 'UTC'
                WHEN 'week' THEN date_trunc('week', n AT TIME ZONE 'UTC') AT TIME ZONE 'UTC'
                WHEN 'month' THEN date_trunc('month', n AT TIME ZONE 'UTC') AT TIME ZONE 'UTC'
                WHEN 'year' THEN date_trunc('year', n AT TIME ZONE 'UTC') AT TIME ZONE 'UTC'
                ELSE '-infinity'::timestamptz END;
    r := r || jsonb_build_object(k, jsonb_build_object(
      'commission', coalesce((SELECT sum(platform_fee) FROM public.tasks WHERE paid_at IS NOT NULL AND paid_at >= s), 0),
      'paid_out', coalesce((SELECT sum(amount) FROM public.payout_requests WHERE status='completed' AND completed_at >= s), 0)));
  END LOOP;
  RETURN r || jsonb_build_object('escrow', coalesce((SELECT sum(coalesce(approved_price, price)) FROM public.tasks
    WHERE paid_at IS NOT NULL AND status IN ('open','agreement_pending','locked','submitted','disputed')), 0));
END $function$;

-- Client edits before the task is live
CREATE OR REPLACE FUNCTION public.client_edit_task(_task_id uuid, _title text, _description text, _deadline timestamptz)
RETURNS public.tasks LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE t public.tasks;
BEGIN
 SELECT * INTO t FROM public.tasks WHERE id=_task_id FOR UPDATE;
 IF NOT FOUND OR t.client_id IS DISTINCT FROM (select auth.uid()) THEN RAISE EXCEPTION 'Task not found'; END IF;
 IF t.status NOT IN ('pending_price_review','needs_client_revision','payment_due','scheduling_open') THEN RAISE EXCEPTION 'This task is already live. Use the task chat to discuss any changes with your worker.'; END IF;
 IF length(btrim(coalesce(_title,''))) NOT BETWEEN 1 AND 140 OR length(btrim(coalesce(_description,''))) NOT BETWEEN 1 AND 5000 THEN RAISE EXCEPTION 'Enter a title (up to 140 characters) and description (up to 5,000)'; END IF;
 IF _deadline IS NULL OR _deadline<=now() THEN RAISE EXCEPTION 'Choose a future deadline'; END IF;
 UPDATE public.tasks SET title=btrim(_title),description=btrim(_description),deadline=_deadline WHERE id=t.id RETURNING * INTO t;
 RETURN t;
END $$;

-- Client cancellation of a funded, unassigned task (refund is recorded, not transferred)
CREATE OR REPLACE FUNCTION public.client_cancel_task(_task_id uuid)
RETURNS public.tasks LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE t public.tasks; base numeric; fee numeric;
BEGIN
 SELECT * INTO t FROM public.tasks WHERE id=_task_id FOR UPDATE;
 IF NOT FOUND OR t.client_id IS DISTINCT FROM (select auth.uid()) THEN RAISE EXCEPTION 'Task not found'; END IF;
 IF t.status<>'open' OR t.paid_at IS NULL OR t.locked_by IS NOT NULL OR t.active_negotiation_id IS NOT NULL THEN RAISE EXCEPTION 'Tasks can only be cancelled while funded and before a worker is assigned'; END IF;
 base := coalesce(t.approved_price,t.price);
 fee := CASE WHEN t.project_protection THEN 0 ELSE round(base*0.05,2) END;
 UPDATE public.tasks SET status='cancelled',cancelled_at=now(),cancellation_fee=fee,refund_amount=base-fee WHERE id=t.id RETURNING * INTO t;
 RETURN t;
END $$;

-- Time slots for scheduled tasks
CREATE OR REPLACE FUNCTION public.set_task_time_slots(_task_id uuid, _slots jsonb)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE t public.tasks; n integer;
BEGIN
 SELECT * INTO t FROM public.tasks WHERE id=_task_id FOR UPDATE;
 IF NOT FOUND OR t.client_id IS DISTINCT FROM (select auth.uid()) THEN RAISE EXCEPTION 'Task not found'; END IF;
 IF t.status<>'scheduling_open' THEN RAISE EXCEPTION 'Time slots can only be set while scheduling is open'; END IF;
 IF EXISTS(SELECT 1 FROM public.scheduled_calls WHERE task_id=t.id AND status IN ('booked','completed')) THEN RAISE EXCEPTION 'A call is already booked for this task'; END IF;
 IF jsonb_typeof(_slots)<>'array' OR jsonb_array_length(_slots) NOT BETWEEN 2 AND 4 THEN RAISE EXCEPTION 'Add 2 to 4 time slots'; END IF;
 IF EXISTS(SELECT 1 FROM jsonb_array_elements(_slots) s WHERE (s->>'starts_at') IS NULL OR (s->>'starts_at')::timestamptz<=now() OR length(coalesce(s->>'timezone',''))  NOT BETWEEN 1 AND 64) THEN RAISE EXCEPTION 'Each slot needs a future date and time and a timezone'; END IF;
 IF (SELECT count(DISTINCT (s->>'starts_at')::timestamptz) FROM jsonb_array_elements(_slots) s) <> jsonb_array_length(_slots) THEN RAISE EXCEPTION 'Time slots must be different'; END IF;
 DELETE FROM public.task_time_slots WHERE task_id=t.id;
 INSERT INTO public.task_time_slots(task_id,starts_at,timezone) SELECT t.id,(s->>'starts_at')::timestamptz,s->>'timezone' FROM jsonb_array_elements(_slots) s;
 GET DIAGNOSTICS n = ROW_COUNT;
 RETURN n;
END $$;

-- Worker board of scheduled tasks with bookable slots
CREATE OR REPLACE FUNCTION public.scheduling_task_board()
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO '' AS $$
DECLARE uid uuid := (select auth.uid());
BEGIN
 IF uid IS NULL OR NOT EXISTS(SELECT 1 FROM public.user_roles WHERE user_id=uid AND role='worker') THEN RAISE EXCEPTION 'Workers only'; END IF;
 RETURN coalesce((SELECT jsonb_agg(jsonb_build_object('id',t.id,'title',t.title,'description',t.description,'category',t.category,'tags',t.tags,'min_price',t.min_price,'max_price',t.max_price,'deadline',t.deadline,'created_at',t.created_at,
   'slots',(SELECT coalesce(jsonb_agg(jsonb_build_object('id',s.id,'starts_at',s.starts_at,'timezone',s.timezone) ORDER BY s.starts_at),'[]'::jsonb) FROM public.task_time_slots s WHERE s.task_id=t.id AND s.starts_at>now())) ORDER BY t.created_at DESC)
  FROM public.tasks t WHERE t.status='scheduling_open' AND t.client_id<>uid AND (t.deadline IS NULL OR t.deadline>now())
   AND NOT EXISTS(SELECT 1 FROM public.scheduled_calls c WHERE c.task_id=t.id AND c.status IN ('booked','completed'))
   AND EXISTS(SELECT 1 FROM public.task_time_slots s WHERE s.task_id=t.id AND s.starts_at>now())),'[]'::jsonb);
END $$;

CREATE OR REPLACE FUNCTION public.book_task_call(_slot_id uuid)
RETURNS public.scheduled_calls LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE uid uuid := (select auth.uid()); s public.task_time_slots; t public.tasks; c public.scheduled_calls;
BEGIN
 IF uid IS NULL OR NOT EXISTS(SELECT 1 FROM public.user_roles WHERE user_id=uid AND role='worker') THEN RAISE EXCEPTION 'Workers only'; END IF;
 IF NOT public.worker_payout_verified(uid) THEN RAISE EXCEPTION 'Complete automated payout verification to start taking tasks.'; END IF;
 SELECT * INTO s FROM public.task_time_slots WHERE id=_slot_id;
 IF NOT FOUND THEN RAISE EXCEPTION 'Time slot not found'; END IF;
 SELECT * INTO t FROM public.tasks WHERE id=s.task_id FOR UPDATE;
 IF t.status<>'scheduling_open' OR t.client_id=uid THEN RAISE EXCEPTION 'This task is not open for booking'; END IF;
 IF s.starts_at<=now() THEN RAISE EXCEPTION 'This time slot has passed'; END IF;
 IF EXISTS(SELECT 1 FROM public.scheduled_calls WHERE task_id=t.id AND status IN ('booked','completed')) THEN RAISE EXCEPTION 'Another worker already booked a call for this task'; END IF;
 INSERT INTO public.scheduled_calls(task_id,client_id,worker_id,slot_id,scheduled_at,timezone) VALUES(t.id,t.client_id,uid,s.id,s.starts_at,s.timezone) RETURNING * INTO c;
 INSERT INTO public.worker_notifications(worker_id,task_id,kind,title,body) VALUES
  (uid,t.id,'call_booked',t.title,'Your call is booked. After the call, agree on the final budget on the task.'),
  (t.client_id,t.id,'call_booked',t.title,'A worker booked a call for this task. After the call, agree on the final budget.')
 ON CONFLICT(worker_id,task_id,kind) DO NOTHING;
 RETURN c;
END $$;

-- Calls with task details for the signed-in participant
CREATE OR REPLACE FUNCTION public.my_scheduled_calls()
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO '' AS $$
DECLARE uid uuid := (select auth.uid());
BEGIN
 IF uid IS NULL THEN RAISE EXCEPTION 'Sign in required'; END IF;
 RETURN coalesce((SELECT jsonb_agg(jsonb_build_object('id',c.id,'task_id',c.task_id,'task_title',t.title,'task_status',t.status,'client_id',c.client_id,'worker_id',c.worker_id,
   'client_name',coalesce(NULLIF(cp.business_name,''),cp.name),'worker_name',wp.name,'scheduled_at',c.scheduled_at,'timezone',c.timezone,'status',c.status,
   'proposal',(SELECT jsonb_build_object('id',p.id,'amount',p.amount,'proposed_by',p.proposed_by,'status',p.status) FROM public.task_budget_proposals p WHERE p.call_id=c.id AND p.status IN ('pending','confirmed') ORDER BY p.created_at DESC LIMIT 1)) ORDER BY c.scheduled_at)
  FROM public.scheduled_calls c JOIN public.tasks t ON t.id=c.task_id JOIN public.profiles cp ON cp.user_id=c.client_id JOIN public.profiles wp ON wp.user_id=c.worker_id
  WHERE (c.client_id=uid OR c.worker_id=uid) AND c.status IN ('booked','completed') AND t.status IN ('scheduling_open','payment_due')),'[]'::jsonb);
END $$;

CREATE OR REPLACE FUNCTION public.propose_task_budget(_call_id uuid, _amount numeric)
RETURNS public.task_budget_proposals LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE uid uuid := (select auth.uid()); c public.scheduled_calls; t public.tasks; p public.task_budget_proposals;
BEGIN
 SELECT * INTO c FROM public.scheduled_calls WHERE id=_call_id;
 IF NOT FOUND OR uid IS NULL OR uid NOT IN (c.client_id,c.worker_id) THEN RAISE EXCEPTION 'Call not found'; END IF;
 SELECT * INTO t FROM public.tasks WHERE id=c.task_id FOR UPDATE;
 IF t.status<>'scheduling_open' OR c.status<>'booked' THEN RAISE EXCEPTION 'The budget is no longer open for proposals'; END IF;
 IF c.scheduled_at>now() THEN RAISE EXCEPTION 'You can finalize the budget after the call time'; END IF;
 IF _amount IS NULL OR _amount::text IN ('NaN','Infinity','-Infinity') OR _amount<=0 OR _amount>1000000 OR _amount<>round(_amount,2) THEN RAISE EXCEPTION 'Enter a positive USD amount with no more than two decimals'; END IF;
 UPDATE public.task_budget_proposals SET status='superseded',decided_at=now() WHERE call_id=c.id AND status='pending';
 INSERT INTO public.task_budget_proposals(task_id,call_id,client_id,worker_id,proposed_by,amount) VALUES(t.id,c.id,c.client_id,c.worker_id,uid,_amount) RETURNING * INTO p;
 INSERT INTO public.worker_notifications(worker_id,task_id,kind,title,body) VALUES(CASE WHEN uid=c.client_id THEN c.worker_id ELSE c.client_id END,t.id,'budget_proposed',t.title,'A final budget was proposed. Review and confirm it on the task.')
 ON CONFLICT(worker_id,task_id,kind) DO UPDATE SET read_at=NULL, created_at=now();
 RETURN p;
END $$;

CREATE OR REPLACE FUNCTION public.confirm_task_budget(_proposal_id uuid)
RETURNS public.tasks LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE uid uuid := (select auth.uid()); p public.task_budget_proposals; t public.tasks;
BEGIN
 SELECT * INTO p FROM public.task_budget_proposals WHERE id=_proposal_id;
 IF NOT FOUND OR uid IS NULL OR uid NOT IN (p.client_id,p.worker_id) THEN RAISE EXCEPTION 'Proposal not found'; END IF;
 IF uid=p.proposed_by THEN RAISE EXCEPTION 'The other party must confirm your proposal'; END IF;
 SELECT * INTO t FROM public.tasks WHERE id=p.task_id FOR UPDATE;
 SELECT * INTO p FROM public.task_budget_proposals WHERE id=_proposal_id FOR UPDATE;
 IF p.status<>'pending' OR t.status<>'scheduling_open' THEN RAISE EXCEPTION 'This proposal is no longer pending'; END IF;
 UPDATE public.task_budget_proposals SET status='confirmed',decided_at=now() WHERE id=p.id;
 UPDATE public.scheduled_calls SET status='completed' WHERE id=p.call_id;
 UPDATE public.tasks SET status='payment_due',approved_price=p.amount,price=p.amount,platform_fee=public.task_marketplace_fee(p.amount),protection_fee=public.task_protection_fee(p.amount,t.project_protection) WHERE id=t.id RETURNING * INTO t;
 RETURN t;
END $$;

DO $$ DECLARE f text; BEGIN
 FOREACH f IN ARRAY ARRAY['client_edit_task(uuid,text,text,timestamptz)','client_cancel_task(uuid)','set_task_time_slots(uuid,jsonb)','scheduling_task_board()','book_task_call(uuid)','my_scheduled_calls()','propose_task_budget(uuid,numeric)','confirm_task_budget(uuid)'] LOOP
  EXECUTE format('REVOKE EXECUTE ON FUNCTION public.%s FROM public, anon', f);
  EXECUTE format('GRANT EXECUTE ON FUNCTION public.%s TO authenticated', f);
 END LOOP;
END $$;
REVOKE EXECUTE ON FUNCTION public.task_protection_fee(numeric,boolean) FROM anon;