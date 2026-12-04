-- ===== Milestone plan at posting: prepared before payment, public while the task is open, active once a worker is assigned =====
ALTER TABLE public.pending_task_posts
  ADD COLUMN blueprint jsonb,
  ADD COLUMN blueprint_status text NOT NULL DEFAULT 'none' CHECK (blueprint_status IN ('none','generated','needs_clarification','infeasible','failed')),
  ADD COLUMN blueprint_reasons jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN blueprint_reviewed_at timestamptz;

ALTER TABLE public.blueprint_generation_runs ALTER COLUMN task_id DROP NOT NULL;
ALTER TABLE public.blueprint_generation_runs ADD COLUMN post_id uuid REFERENCES public.pending_task_posts(id);
ALTER TABLE public.blueprint_generation_runs ADD CONSTRAINT blueprint_generation_runs_subject_check CHECK (num_nonnulls(task_id, post_id) = 1);
CREATE INDEX blueprint_generation_runs_post_idx ON public.blueprint_generation_runs(post_id, created_at DESC);
CREATE INDEX blueprint_generation_runs_requester_idx ON public.blueprint_generation_runs(requested_by, created_at DESC);
CREATE UNIQUE INDEX blueprint_generation_runs_one_running_post ON public.blueprint_generation_runs(post_id) WHERE outcome = 'running';

-- A plan exists before a worker does: the worker is filled in once, when the client accepts one.
ALTER TABLE public.project_blueprints ALTER COLUMN worker_id DROP NOT NULL;
ALTER TABLE public.blueprint_milestones ALTER COLUMN worker_id DROP NOT NULL;

CREATE OR REPLACE FUNCTION public.guard_blueprint_immutable() RETURNS trigger LANGUAGE plpgsql SET search_path TO '' AS $fn$
DECLARE keep text[] := ARRAY['status','client_confirmed_at','client_confirmed_hash','worker_accepted_at','worker_accepted_hash','agreed_at'];
BEGIN
  IF TG_OP = 'DELETE' THEN RAISE EXCEPTION 'Milestone plans are permanent records and cannot be deleted'; END IF;
  -- The worker can be set once, on a plan that was published without one; never changed or cleared afterwards.
  IF OLD.worker_id IS NULL AND NEW.worker_id IS NOT NULL AND OLD.status = 'proposed' THEN keep := keep || 'worker_id'::text; END IF;
  IF (to_jsonb(NEW) - keep) IS DISTINCT FROM (to_jsonb(OLD) - keep) THEN RAISE EXCEPTION 'A milestone plan cannot be edited; changes need a new version'; END IF;
  IF (OLD.client_confirmed_at IS NOT NULL AND (NEW.client_confirmed_at IS DISTINCT FROM OLD.client_confirmed_at OR NEW.client_confirmed_hash IS DISTINCT FROM OLD.client_confirmed_hash))
     OR (OLD.worker_accepted_at IS NOT NULL AND (NEW.worker_accepted_at IS DISTINCT FROM OLD.worker_accepted_at OR NEW.worker_accepted_hash IS DISTINCT FROM OLD.worker_accepted_hash))
     OR (OLD.agreed_at IS NOT NULL AND NEW.agreed_at IS DISTINCT FROM OLD.agreed_at) THEN
    RAISE EXCEPTION 'A recorded confirmation cannot be changed';
  END IF;
  IF NEW.client_confirmed_hash IS DISTINCT FROM OLD.client_confirmed_hash AND NEW.client_confirmed_hash <> OLD.blueprint_hash
     OR NEW.worker_accepted_hash IS DISTINCT FROM OLD.worker_accepted_hash AND NEW.worker_accepted_hash <> OLD.blueprint_hash THEN
    RAISE EXCEPTION 'A confirmation must match the plan it confirms';
  END IF;
  IF NEW.worker_accepted_at IS NOT NULL AND NEW.worker_id IS NULL THEN RAISE EXCEPTION 'A plan without a worker cannot be accepted by one'; END IF;
  IF NEW.status <> OLD.status AND NOT ((OLD.status = 'proposed' AND NEW.status IN ('agreed','void','superseded')) OR (OLD.status = 'agreed' AND NEW.status IN ('void','superseded'))) THEN
    RAISE EXCEPTION 'That plan status change is not allowed';
  END IF;
  IF NEW.status = 'agreed' AND (NEW.client_confirmed_at IS NULL OR NEW.worker_accepted_at IS NULL) THEN RAISE EXCEPTION 'Both parties must confirm the plan'; END IF;
  RETURN NEW;
END $fn$;

CREATE OR REPLACE FUNCTION public.guard_milestone_immutable() RETURNS trigger LANGUAGE plpgsql SET search_path TO '' AS $fn$
DECLARE keep text[] := ARRAY['status','revision_rounds_used','verified_at'];
BEGIN
  IF TG_OP = 'DELETE' THEN RAISE EXCEPTION 'Milestones are permanent records and cannot be deleted'; END IF;
  IF OLD.worker_id IS NULL AND NEW.worker_id IS NOT NULL THEN keep := keep || 'worker_id'::text; END IF;
  IF (to_jsonb(NEW) - keep) IS DISTINCT FROM (to_jsonb(OLD) - keep) THEN RAISE EXCEPTION 'A milestone cannot be edited; changes need a new plan version'; END IF;
  IF OLD.status = 'verified' AND NEW.status <> 'verified' THEN RAISE EXCEPTION 'A verified milestone cannot be reopened'; END IF;
  IF NEW.revision_rounds_used < OLD.revision_rounds_used THEN RAISE EXCEPTION 'Revision rounds cannot be reduced'; END IF;
  RETURN NEW;
END $fn$;

-- ===== Plan on the unpaid post (service role only; the generator function calls it) =====
CREATE OR REPLACE FUNCTION public.store_post_blueprint_internal(_post_id uuid, _blueprint jsonb) RETURNS public.pending_task_posts
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $fn$
DECLARE p public.pending_task_posts; budget integer; total integer; n integer;
BEGIN
  SELECT * INTO p FROM public.pending_task_posts WHERE id = _post_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Task post not found'; END IF;
  IF p.blueprint IS NOT NULL THEN RETURN p; END IF;
  IF p.status <> 'awaiting_payment' THEN RAISE EXCEPTION 'This task has already been paid for'; END IF;
  IF NOT public.milestone_eligible(p.price) THEN RAISE EXCEPTION 'Milestones are available only for tasks under $399'; END IF;
  budget := round(p.price * 100)::integer;
  IF (_blueprint->>'budget_cents')::integer IS DISTINCT FROM budget THEN RAISE EXCEPTION 'The plan budget must equal the task price'; END IF;
  n := jsonb_array_length(_blueprint->'milestones');
  IF n IS NULL OR n < 1 OR n > 12 THEN RAISE EXCEPTION 'A plan needs 1 to 12 milestones'; END IF;
  SELECT sum((x->>'allocation_cents')::integer) INTO total FROM jsonb_array_elements(_blueprint->'milestones') x;
  IF total IS DISTINCT FROM budget THEN RAISE EXCEPTION 'Milestone allocations must add up to the task price exactly'; END IF;
  IF coalesce(_blueprint->>'blueprint_hash', '') = '' THEN RAISE EXCEPTION 'The plan needs its fingerprint'; END IF;
  UPDATE public.pending_task_posts SET blueprint = _blueprint, blueprint_status = 'generated', blueprint_reasons = '[]'::jsonb WHERE id = p.id RETURNING * INTO p;
  RETURN p;
END $fn$;
REVOKE EXECUTE ON FUNCTION public.store_post_blueprint_internal(uuid, jsonb) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.store_post_blueprint_internal(uuid, jsonb) TO service_role;

-- The client records that they read the plan, just before paying. Paying without this leaves the plan unconfirmed by the client.
CREATE OR REPLACE FUNCTION public.review_post_blueprint(_post_id uuid) RETURNS public.pending_task_posts
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $fn$
DECLARE uid uuid := (select auth.uid()); p public.pending_task_posts;
BEGIN
  SELECT * INTO p FROM public.pending_task_posts WHERE id = _post_id FOR UPDATE;
  IF NOT FOUND OR uid IS NULL OR p.client_id <> uid THEN RAISE EXCEPTION 'Task post not found'; END IF;
  IF p.status <> 'awaiting_payment' THEN RAISE EXCEPTION 'This task has already been paid for'; END IF;
  IF p.blueprint IS NULL THEN RAISE EXCEPTION 'There is no milestone plan to review yet'; END IF;
  IF p.blueprint_reviewed_at IS NULL THEN
    UPDATE public.pending_task_posts SET blueprint_reviewed_at = now() WHERE id = p.id RETURNING * INTO p;
  END IF;
  RETURN p;
END $fn$;
REVOKE EXECUTE ON FUNCTION public.review_post_blueprint(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.review_post_blueprint(uuid) TO authenticated;

-- Turns the plan saved on a paid post into the task's permanent plan, with no worker yet.
CREATE OR REPLACE FUNCTION public.attach_post_blueprint_internal(_post_id uuid, _task_id uuid) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $fn$
DECLARE p public.pending_task_posts; t public.tasks; bid uuid; m jsonb; j jsonb; hash text;
BEGIN
  SELECT * INTO p FROM public.pending_task_posts WHERE id = _post_id;
  SELECT * INTO t FROM public.tasks WHERE id = _task_id;
  IF p.id IS NULL OR t.id IS NULL OR p.blueprint IS NULL OR t.client_id <> p.client_id THEN RETURN NULL; END IF;
  IF NOT public.milestone_eligible(t.price) THEN RETURN NULL; END IF;
  SELECT id INTO bid FROM public.project_blueprints WHERE task_id = t.id LIMIT 1;
  IF bid IS NOT NULL THEN RETURN bid; END IF;
  j := p.blueprint; hash := j->>'blueprint_hash';
  INSERT INTO public.project_blueprints(task_id, version, client_id, worker_id, budget_cents, total_hours, deadline, timezone, confidence, workload_ratio, work_packages, analysis, ai_model, prompt_version, config_version, input_hash, blueprint_hash, client_confirmed_at, client_confirmed_hash)
  VALUES (t.id, 1, t.client_id, NULL, round(t.price * 100)::integer, (j->>'total_hours')::numeric, t.deadline, coalesce(j->>'timezone', 'UTC'), (j->>'confidence')::numeric, (j->>'workload_ratio')::numeric,
    j->'work_packages', coalesce(j->'analysis', '{}'::jsonb), j->>'ai_model', j->>'prompt_version', j->>'config_version', j->>'input_hash', hash,
    p.blueprint_reviewed_at, CASE WHEN p.blueprint_reviewed_at IS NOT NULL THEN hash END)
  RETURNING id INTO bid;
  FOR m IN SELECT * FROM jsonb_array_elements(j->'milestones') LOOP
    INSERT INTO public.blueprint_milestones(blueprint_id, task_id, client_id, worker_id, sequence, title, description, expected_output, work_package_ids, estimated_hours, allocation_cents, work_value, target_date, acceptance_criteria, evidence_requirements, depends_on)
    VALUES (bid, t.id, t.client_id, NULL, (m->>'sequence')::integer, m->>'title', m->>'description', m->>'expected_output', coalesce(m->'work_package_ids', '[]'::jsonb),
      (m->>'estimated_hours')::numeric, (m->>'allocation_cents')::integer, (m->>'work_value')::numeric, (m->>'target_date')::timestamptz, m->'acceptance_criteria', coalesce(m->'evidence_requirements', '[]'::jsonb), coalesce(m->'depends_on', '[]'::jsonb));
  END LOOP;
  RETURN bid;
END $fn$;
REVOKE EXECUTE ON FUNCTION public.attach_post_blueprint_internal(uuid, uuid) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.attach_post_blueprint_internal(uuid, uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.create_paid_task_internal(_post_id uuid, _amount numeric, _reference text)
 RETURNS public.tasks LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $fn$
DECLARE p public.pending_task_posts; t public.tasks;
BEGIN
 IF _amount IS NULL OR _amount::text IN ('NaN','Infinity','-Infinity') OR _amount<=0 OR _reference IS NULL OR _reference !~ '^whop:pay_[A-Za-z0-9]+$' THEN RAISE EXCEPTION 'Valid Whop funding confirmation is required'; END IF;
 SELECT * INTO p FROM public.pending_task_posts WHERE id=_post_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Task post not found'; END IF;
 IF p.status='paid' THEN SELECT * INTO t FROM public.tasks WHERE id=p.task_id; RETURN t; END IF;
 IF _amount < p.price + p.platform_fee THEN RAISE EXCEPTION 'Paid amount is less than the amount owed'; END IF;
 INSERT INTO public.tasks(client_id,title,description,category,min_price,max_price,price,approved_price,platform_fee,protection_fee,status,deadline,tags,urgent,paid_at,payment_reference)
 VALUES(p.client_id,p.title,p.description,p.category,p.price,p.price,p.price,p.price,p.platform_fee,0,'open',p.deadline,p.tags,p.urgent,now(),_reference)
 RETURNING * INTO t;
 UPDATE public.pending_task_posts SET status='paid', task_id=t.id, paid_at=now(), payment_reference=_reference WHERE id=p.id;
 -- The milestone plan is an add-on: a problem with it must never stop a paid task from going live.
 IF p.blueprint IS NOT NULL THEN
   BEGIN
     PERFORM public.attach_post_blueprint_internal(p.id, t.id);
   EXCEPTION WHEN OTHERS THEN
     RAISE WARNING 'Milestone plan could not be attached to task %: %', t.id, SQLERRM;
   END;
 END IF;
 RETURN t;
END $fn$;

-- ===== Assignment: the accepted worker joins the published plan =====
CREATE OR REPLACE FUNCTION public.assign_blueprint_worker() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $fn$
DECLARE bid uuid;
BEGIN
  UPDATE public.project_blueprints SET worker_id = NEW.worker_id WHERE task_id = NEW.task_id AND status = 'proposed' AND worker_id IS NULL RETURNING id INTO bid;
  IF bid IS NULL THEN RETURN NEW; END IF;
  UPDATE public.blueprint_milestones SET worker_id = NEW.worker_id WHERE blueprint_id = bid AND worker_id IS NULL;
  IF NEW.client_agreed_at IS NOT NULL THEN PERFORM public.confirm_blueprint_internal(bid, NEW.client_id); END IF;
  IF NEW.worker_agreed_at IS NOT NULL THEN PERFORM public.confirm_blueprint_internal(bid, NEW.worker_id); END IF;
  PERFORM public.milestone_notify(NEW.worker_id, NEW.task_id, 'blueprint_ready', 'This task has a milestone plan. Agreeing to the Project Agreement confirms it and starts the milestones.');
  RETURN NEW;
END $fn$;
CREATE TRIGGER task_agreements_assign_blueprint_worker AFTER INSERT ON public.task_agreements FOR EACH ROW EXECUTE FUNCTION public.assign_blueprint_worker();

-- A task that goes back to open keeps the departed worker's plan as void history and reopens the same plan for the next worker.
CREATE OR REPLACE FUNCTION public.reissue_open_blueprint_internal(_task_id uuid) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $fn$
DECLARE b public.project_blueprints; nid uuid;
BEGIN
  SELECT * INTO b FROM public.project_blueprints WHERE task_id = _task_id ORDER BY version DESC LIMIT 1;
  IF NOT FOUND OR b.status <> 'void' THEN RETURN NULL; END IF;
  IF NOT public.milestone_eligible(b.budget_cents / 100.0) THEN RETURN NULL; END IF;
  INSERT INTO public.project_blueprints(task_id, version, client_id, worker_id, budget_cents, currency, total_hours, deadline, timezone, confidence, workload_ratio, work_packages, analysis, ai_model, prompt_version, config_version, input_hash, blueprint_hash, client_confirmed_at, client_confirmed_hash)
  VALUES (b.task_id, b.version + 1, b.client_id, NULL, b.budget_cents, b.currency, b.total_hours, b.deadline, b.timezone, b.confidence, b.workload_ratio, b.work_packages, b.analysis, b.ai_model, b.prompt_version, b.config_version, b.input_hash, b.blueprint_hash, b.client_confirmed_at, b.client_confirmed_hash)
  RETURNING id INTO nid;
  INSERT INTO public.blueprint_milestones(blueprint_id, task_id, client_id, worker_id, sequence, title, description, expected_output, work_package_ids, estimated_hours, allocation_cents, work_value, target_date, acceptance_criteria, evidence_requirements, depends_on)
  SELECT nid, task_id, client_id, NULL, sequence, title, description, expected_output, work_package_ids, estimated_hours, allocation_cents, work_value, target_date, acceptance_criteria, evidence_requirements, depends_on
  FROM public.blueprint_milestones WHERE blueprint_id = b.id;
  RETURN nid;
END $fn$;
REVOKE EXECUTE ON FUNCTION public.reissue_open_blueprint_internal(uuid) FROM public, anon, authenticated;

CREATE OR REPLACE FUNCTION public.void_blueprint_on_reopen() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $fn$
BEGIN
  IF NEW.status = 'open' AND OLD.status <> 'open' THEN
    UPDATE public.project_blueprints SET status = 'void' WHERE task_id = NEW.id AND status IN ('proposed','agreed') AND worker_id IS NOT NULL;
    PERFORM public.reissue_open_blueprint_internal(NEW.id);
  END IF;
  RETURN NEW;
END $fn$;

-- ===== Reading the plan of an open task (any signed-in member; never client details) =====
CREATE OR REPLACE FUNCTION public.task_public_plan(_task_id uuid) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO '' AS $fn$
DECLARE uid uuid := (select auth.uid()); t public.tasks; b public.project_blueprints;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Sign in required'; END IF;
  SELECT * INTO t FROM public.tasks WHERE id = _task_id;
  IF NOT FOUND OR NOT (t.status = 'open' OR t.client_id = uid OR public.is_admin()) THEN RETURN NULL; END IF;
  SELECT * INTO b FROM public.project_blueprints WHERE task_id = t.id AND status IN ('proposed','agreed');
  IF NOT FOUND THEN RETURN NULL; END IF;
  RETURN jsonb_build_object('version', b.version, 'total_hours', b.total_hours, 'budget_cents', b.budget_cents,
    'analysis', jsonb_build_object('caution', coalesce(b.analysis->'caution', 'false'::jsonb)),
    'milestones', (SELECT jsonb_agg(jsonb_build_object('id', m.id, 'sequence', m.sequence, 'title', m.title, 'description', m.description, 'expected_output', m.expected_output,
        'estimated_hours', m.estimated_hours, 'allocation_cents', m.allocation_cents, 'target_date', m.target_date,
        'acceptance_criteria', m.acceptance_criteria, 'evidence_requirements', m.evidence_requirements, 'depends_on', m.depends_on, 'status', m.status) ORDER BY m.sequence)
      FROM public.blueprint_milestones m WHERE m.blueprint_id = b.id));
END $fn$;
REVOKE EXECUTE ON FUNCTION public.task_public_plan(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.task_public_plan(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.open_task_board(_fast boolean DEFAULT false)
 RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $fn$
DECLARE uid uuid := (select auth.uid()); is_worker boolean;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Sign in required'; END IF;
  is_worker := public.active_role(uid)='worker';
  IF is_worker AND NOT public.worker_payout_verified(uid) THEN RAISE EXCEPTION 'Complete automated payout verification to start taking tasks.'; END IF;
  -- Urgent tasks live only in Dashtask (_fast); Home never lists them.
  RETURN coalesce((SELECT jsonb_agg(jsonb_build_object(
      'id',t.id,'title',t.title,'description',t.description,'category',t.category,'tags',t.tags,
      'price',coalesce(t.approved_price,t.price),'deadline',t.deadline,'created_at',t.created_at,
      'client_name',coalesce(nullif(btrim(p.name),''),'Client'),'client_avatar_url',p.avatar_url,
      'is_funded',t.paid_at IS NOT NULL,
      'urgent',public.task_is_urgent(t.urgent,t.deadline,t.created_at),
      'has_plan',EXISTS(SELECT 1 FROM public.project_blueprints b WHERE b.task_id=t.id AND b.status IN ('proposed','agreed')),
      'awaiting_decision',t.active_negotiation_id IS NOT NULL) ORDER BY t.created_at DESC, t.id)
    FROM public.tasks t
    LEFT JOIN public.profiles p ON p.user_id=t.client_id
    WHERE t.status='open' AND (t.deadline IS NULL OR t.deadline>now())
      AND (NOT is_worker OR t.client_id<>uid)
      AND NOT EXISTS(SELECT 1 FROM public.hidden_tasks h WHERE h.worker_id=uid AND h.task_id=t.id)
      AND public.task_is_urgent(t.urgent,t.deadline,t.created_at) = coalesce(_fast,false)), '[]'::jsonb);
END $fn$;