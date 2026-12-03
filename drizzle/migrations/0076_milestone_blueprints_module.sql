-- ===== Milestone module: additive only =====
INSERT INTO public.platform_config(key, enabled, description)
VALUES ('milestones_enabled', true, 'AI milestone plans for tasks under $399')
ON CONFLICT (key) DO NOTHING;

CREATE OR REPLACE FUNCTION public.milestone_max_price() RETURNS numeric LANGUAGE sql IMMUTABLE SET search_path TO '' AS $$ SELECT 399::numeric $$;
CREATE OR REPLACE FUNCTION public.milestone_revision_limit() RETURNS integer LANGUAGE sql IMMUTABLE SET search_path TO '' AS $$ SELECT 2 $$;
CREATE OR REPLACE FUNCTION public.milestone_eligible(_price numeric) RETURNS boolean LANGUAGE sql STABLE SET search_path TO '' AS $$
  SELECT _price IS NOT NULL AND _price < public.milestone_max_price() AND public.feature_enabled('milestones_enabled') $$;

CREATE TABLE public.blueprint_generation_runs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  task_id uuid NOT NULL REFERENCES public.tasks(id),
  requested_by uuid NOT NULL,
  outcome text NOT NULL DEFAULT 'running' CHECK (outcome IN ('running','generated','needs_clarification','infeasible','failed')),
  confidence numeric,
  reasons jsonb NOT NULL DEFAULT '[]'::jsonb,
  ai_model text,
  prompt_version text,
  config_version text,
  input_hash text,
  output_hash text,
  created_at timestamptz NOT NULL DEFAULT now(),
  finished_at timestamptz
);
GRANT SELECT ON public.blueprint_generation_runs TO authenticated;
GRANT ALL ON public.blueprint_generation_runs TO service_role;
ALTER TABLE public.blueprint_generation_runs ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Requester and staff read generation runs" ON public.blueprint_generation_runs FOR SELECT TO authenticated
  USING (requested_by = (select auth.uid()) OR (select public.is_admin()));
CREATE INDEX blueprint_generation_runs_task_idx ON public.blueprint_generation_runs(task_id, created_at DESC);
CREATE UNIQUE INDEX blueprint_generation_runs_one_running ON public.blueprint_generation_runs(task_id) WHERE outcome = 'running';

CREATE TABLE public.project_blueprints (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  task_id uuid NOT NULL REFERENCES public.tasks(id),
  version integer NOT NULL CHECK (version > 0),
  status text NOT NULL DEFAULT 'proposed' CHECK (status IN ('proposed','agreed','void','superseded')),
  client_id uuid NOT NULL,
  worker_id uuid NOT NULL,
  budget_cents integer NOT NULL CHECK (budget_cents > 0),
  currency text NOT NULL DEFAULT 'USD',
  total_hours numeric NOT NULL CHECK (total_hours >= 0),
  deadline timestamptz,
  timezone text NOT NULL DEFAULT 'UTC',
  confidence numeric NOT NULL CHECK (confidence >= 0 AND confidence <= 100),
  workload_ratio numeric,
  work_packages jsonb NOT NULL,
  analysis jsonb NOT NULL DEFAULT '{}'::jsonb,
  ai_model text NOT NULL,
  prompt_version text NOT NULL,
  config_version text NOT NULL,
  input_hash text NOT NULL,
  blueprint_hash text NOT NULL,
  client_confirmed_at timestamptz,
  client_confirmed_hash text,
  worker_accepted_at timestamptz,
  worker_accepted_hash text,
  agreed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (task_id, version)
);
GRANT SELECT ON public.project_blueprints TO authenticated;
GRANT ALL ON public.project_blueprints TO service_role;
ALTER TABLE public.project_blueprints ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Participants and staff read blueprints" ON public.project_blueprints FOR SELECT TO authenticated
  USING (client_id = (select auth.uid()) OR worker_id = (select auth.uid()) OR (select public.is_admin()));
CREATE UNIQUE INDEX project_blueprints_one_current ON public.project_blueprints(task_id) WHERE status IN ('proposed','agreed');
CREATE INDEX project_blueprints_client_idx ON public.project_blueprints(client_id);
CREATE INDEX project_blueprints_worker_idx ON public.project_blueprints(worker_id);

CREATE TABLE public.blueprint_milestones (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  blueprint_id uuid NOT NULL REFERENCES public.project_blueprints(id),
  task_id uuid NOT NULL REFERENCES public.tasks(id),
  client_id uuid NOT NULL,
  worker_id uuid NOT NULL,
  sequence integer NOT NULL CHECK (sequence > 0),
  title text NOT NULL,
  description text NOT NULL,
  expected_output text NOT NULL,
  work_package_ids jsonb NOT NULL DEFAULT '[]'::jsonb,
  estimated_hours numeric NOT NULL CHECK (estimated_hours >= 0),
  allocation_cents integer NOT NULL CHECK (allocation_cents > 0),
  work_value numeric NOT NULL CHECK (work_value >= 0),
  target_date timestamptz,
  acceptance_criteria jsonb NOT NULL CHECK (jsonb_typeof(acceptance_criteria) = 'array' AND jsonb_array_length(acceptance_criteria) > 0),
  evidence_requirements jsonb NOT NULL DEFAULT '[]'::jsonb,
  depends_on jsonb NOT NULL DEFAULT '[]'::jsonb,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','submitted','revision_requested','verified')),
  revision_rounds_used integer NOT NULL DEFAULT 0 CHECK (revision_rounds_used >= 0),
  verified_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (blueprint_id, sequence)
);
GRANT SELECT ON public.blueprint_milestones TO authenticated;
GRANT ALL ON public.blueprint_milestones TO service_role;
ALTER TABLE public.blueprint_milestones ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Participants and staff read milestones" ON public.blueprint_milestones FOR SELECT TO authenticated
  USING (client_id = (select auth.uid()) OR worker_id = (select auth.uid()) OR (select public.is_admin()));
CREATE INDEX blueprint_milestones_task_idx ON public.blueprint_milestones(task_id);
CREATE INDEX blueprint_milestones_client_idx ON public.blueprint_milestones(client_id);
CREATE INDEX blueprint_milestones_worker_idx ON public.blueprint_milestones(worker_id);

CREATE TABLE public.milestone_submissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  milestone_id uuid NOT NULL REFERENCES public.blueprint_milestones(id),
  task_id uuid NOT NULL REFERENCES public.tasks(id),
  client_id uuid NOT NULL,
  worker_id uuid NOT NULL,
  version integer NOT NULL CHECK (version > 0),
  note text NOT NULL,
  evidence_url text,
  submitted_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (milestone_id, version)
);
GRANT SELECT ON public.milestone_submissions TO authenticated;
GRANT ALL ON public.milestone_submissions TO service_role;
ALTER TABLE public.milestone_submissions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Participants and staff read milestone submissions" ON public.milestone_submissions FOR SELECT TO authenticated
  USING (client_id = (select auth.uid()) OR worker_id = (select auth.uid()) OR (select public.is_admin()));
CREATE INDEX milestone_submissions_task_idx ON public.milestone_submissions(task_id);
CREATE INDEX milestone_submissions_client_idx ON public.milestone_submissions(client_id);
CREATE INDEX milestone_submissions_worker_idx ON public.milestone_submissions(worker_id);

CREATE TABLE public.milestone_reviews (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  submission_id uuid NOT NULL UNIQUE REFERENCES public.milestone_submissions(id),
  milestone_id uuid NOT NULL REFERENCES public.blueprint_milestones(id),
  task_id uuid NOT NULL REFERENCES public.tasks(id),
  client_id uuid NOT NULL,
  worker_id uuid NOT NULL,
  decision text NOT NULL CHECK (decision IN ('verified','revision_requested')),
  feedback text,
  revision_round integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.milestone_reviews TO authenticated;
GRANT ALL ON public.milestone_reviews TO service_role;
ALTER TABLE public.milestone_reviews ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Participants and staff read milestone reviews" ON public.milestone_reviews FOR SELECT TO authenticated
  USING (client_id = (select auth.uid()) OR worker_id = (select auth.uid()) OR (select public.is_admin()));
CREATE INDEX milestone_reviews_milestone_idx ON public.milestone_reviews(milestone_id);
CREATE INDEX milestone_reviews_task_idx ON public.milestone_reviews(task_id);
CREATE INDEX milestone_reviews_client_idx ON public.milestone_reviews(client_id);
CREATE INDEX milestone_reviews_worker_idx ON public.milestone_reviews(worker_id);

-- ===== Immutability guards (apply to every role, service role included) =====
CREATE OR REPLACE FUNCTION public.guard_blueprint_immutable() RETURNS trigger LANGUAGE plpgsql SET search_path TO '' AS $$
DECLARE keep text[] := ARRAY['status','client_confirmed_at','client_confirmed_hash','worker_accepted_at','worker_accepted_hash','agreed_at'];
BEGIN
  IF TG_OP = 'DELETE' THEN RAISE EXCEPTION 'Milestone plans are permanent records and cannot be deleted'; END IF;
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
  IF NEW.status <> OLD.status AND NOT ((OLD.status = 'proposed' AND NEW.status IN ('agreed','void','superseded')) OR (OLD.status = 'agreed' AND NEW.status IN ('void','superseded'))) THEN
    RAISE EXCEPTION 'That plan status change is not allowed';
  END IF;
  IF NEW.status = 'agreed' AND (NEW.client_confirmed_at IS NULL OR NEW.worker_accepted_at IS NULL) THEN RAISE EXCEPTION 'Both parties must confirm the plan'; END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER project_blueprints_immutable BEFORE UPDATE OR DELETE ON public.project_blueprints FOR EACH ROW EXECUTE FUNCTION public.guard_blueprint_immutable();

CREATE OR REPLACE FUNCTION public.guard_milestone_immutable() RETURNS trigger LANGUAGE plpgsql SET search_path TO '' AS $$
DECLARE keep text[] := ARRAY['status','revision_rounds_used','verified_at'];
BEGIN
  IF TG_OP = 'DELETE' THEN RAISE EXCEPTION 'Milestones are permanent records and cannot be deleted'; END IF;
  IF (to_jsonb(NEW) - keep) IS DISTINCT FROM (to_jsonb(OLD) - keep) THEN RAISE EXCEPTION 'A milestone cannot be edited; changes need a new plan version'; END IF;
  IF OLD.status = 'verified' AND NEW.status <> 'verified' THEN RAISE EXCEPTION 'A verified milestone cannot be reopened'; END IF;
  IF NEW.revision_rounds_used < OLD.revision_rounds_used THEN RAISE EXCEPTION 'Revision rounds cannot be reduced'; END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER blueprint_milestones_immutable BEFORE UPDATE OR DELETE ON public.blueprint_milestones FOR EACH ROW EXECUTE FUNCTION public.guard_milestone_immutable();

CREATE OR REPLACE FUNCTION public.guard_milestone_append_only() RETURNS trigger LANGUAGE plpgsql SET search_path TO '' AS $$
BEGIN RAISE EXCEPTION 'Milestone submissions and reviews are permanent records'; END $$;
CREATE TRIGGER milestone_submissions_append_only BEFORE UPDATE OR DELETE ON public.milestone_submissions FOR EACH ROW EXECUTE FUNCTION public.guard_milestone_append_only();
CREATE TRIGGER milestone_reviews_append_only BEFORE UPDATE OR DELETE ON public.milestone_reviews FOR EACH ROW EXECUTE FUNCTION public.guard_milestone_append_only();

-- ===== Notifications =====
ALTER TABLE public.worker_notifications DROP CONSTRAINT worker_notifications_kind_check;
ALTER TABLE public.worker_notifications ADD CONSTRAINT worker_notifications_kind_check CHECK (kind = ANY (ARRAY['premium_match','premium_selected','direct_selected','deadline_half','deadline_24h','deadline_2h','call_booked','budget_proposed','agreement_ready','task_cancelled','not_a_fit','work_submitted','worker_interested','worker_assigned','meeting_link','work_started','revision_requested','revision_responded','revision_decided','worker_declined','new_message','dispute_opened','blueprint_ready','milestone_submitted','milestone_reviewed']));

CREATE OR REPLACE FUNCTION public.milestone_notify(_user uuid, _task uuid, _kind text, _body text) RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path TO '' AS $$
  INSERT INTO public.worker_notifications(worker_id, task_id, kind, title, body)
  SELECT _user, t.id, _kind, t.title, _body FROM public.tasks t WHERE t.id = _task
  ON CONFLICT (worker_id, task_id, kind) DO UPDATE SET read_at = NULL, cleared_at = NULL, created_at = now(), body = EXCLUDED.body $$;
REVOKE EXECUTE ON FUNCTION public.milestone_notify(uuid, uuid, text, text) FROM public, anon, authenticated;

-- ===== Blueprint storage (service role only; the generator function calls it) =====
CREATE OR REPLACE FUNCTION public.milestone_task_worker(_task_id uuid) RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO '' AS $$
  SELECT coalesce(
    (SELECT a.worker_id FROM public.task_agreements a JOIN public.tasks t ON t.id = a.task_id WHERE a.task_id = _task_id AND a.status = 'pending' AND t.status = 'agreement_pending' ORDER BY a.created_at DESC LIMIT 1),
    (SELECT t.locked_by FROM public.tasks t WHERE t.id = _task_id AND t.status = 'locked')) $$;
REVOKE EXECUTE ON FUNCTION public.milestone_task_worker(uuid) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.milestone_task_worker(uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.store_blueprint_internal(_task_id uuid, _blueprint jsonb) RETURNS public.project_blueprints
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE t public.tasks; w uuid; b public.project_blueprints; budget integer; total integer; n integer; m jsonb;
BEGIN
  SELECT * INTO t FROM public.tasks WHERE id = _task_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Task not found'; END IF;
  IF NOT public.milestone_eligible(t.price) THEN RAISE EXCEPTION 'Milestones are available only for tasks under $399'; END IF;
  w := public.milestone_task_worker(_task_id);
  IF w IS NULL THEN RAISE EXCEPTION 'A worker must be selected before milestones are generated'; END IF;
  SELECT * INTO b FROM public.project_blueprints WHERE task_id = _task_id AND status IN ('proposed','agreed');
  IF FOUND THEN RETURN b; END IF;
  budget := round(t.price * 100)::integer;
  IF (_blueprint->>'budget_cents')::integer IS DISTINCT FROM budget THEN RAISE EXCEPTION 'The plan budget must equal the task price'; END IF;
  n := jsonb_array_length(_blueprint->'milestones');
  IF n IS NULL OR n < 1 OR n > 12 THEN RAISE EXCEPTION 'A plan needs 1 to 12 milestones'; END IF;
  SELECT sum((x->>'allocation_cents')::integer) INTO total FROM jsonb_array_elements(_blueprint->'milestones') x;
  IF total IS DISTINCT FROM budget THEN RAISE EXCEPTION 'Milestone allocations must add up to the task price exactly'; END IF;
  INSERT INTO public.project_blueprints(task_id, version, client_id, worker_id, budget_cents, total_hours, deadline, timezone, confidence, workload_ratio, work_packages, analysis, ai_model, prompt_version, config_version, input_hash, blueprint_hash)
  VALUES (_task_id, coalesce((SELECT max(version) FROM public.project_blueprints WHERE task_id = _task_id), 0) + 1, t.client_id, w, budget,
    (_blueprint->>'total_hours')::numeric, t.deadline, coalesce(_blueprint->>'timezone', 'UTC'), (_blueprint->>'confidence')::numeric, (_blueprint->>'workload_ratio')::numeric,
    _blueprint->'work_packages', coalesce(_blueprint->'analysis', '{}'::jsonb), _blueprint->>'ai_model', _blueprint->>'prompt_version', _blueprint->>'config_version', _blueprint->>'input_hash', _blueprint->>'blueprint_hash')
  RETURNING * INTO b;
  FOR m IN SELECT * FROM jsonb_array_elements(_blueprint->'milestones') LOOP
    INSERT INTO public.blueprint_milestones(blueprint_id, task_id, client_id, worker_id, sequence, title, description, expected_output, work_package_ids, estimated_hours, allocation_cents, work_value, target_date, acceptance_criteria, evidence_requirements, depends_on)
    VALUES (b.id, _task_id, t.client_id, w, (m->>'sequence')::integer, m->>'title', m->>'description', m->>'expected_output', coalesce(m->'work_package_ids', '[]'::jsonb),
      (m->>'estimated_hours')::numeric, (m->>'allocation_cents')::integer, (m->>'work_value')::numeric, (m->>'target_date')::timestamptz, m->'acceptance_criteria', coalesce(m->'evidence_requirements', '[]'::jsonb), coalesce(m->'depends_on', '[]'::jsonb));
  END LOOP;
  PERFORM public.milestone_notify(t.client_id, _task_id, 'blueprint_ready', 'A milestone plan is ready for this task. Review it and confirm.');
  PERFORM public.milestone_notify(w, _task_id, 'blueprint_ready', 'A milestone plan is ready for this task. Review it and confirm.');
  RETURN b;
END $$;
REVOKE EXECUTE ON FUNCTION public.store_blueprint_internal(uuid, jsonb) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.store_blueprint_internal(uuid, jsonb) TO service_role;

-- ===== Confirmation =====
CREATE OR REPLACE FUNCTION public.confirm_blueprint_internal(_blueprint_id uuid, _uid uuid) RETURNS public.project_blueprints
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE b public.project_blueprints;
BEGIN
  SELECT * INTO b FROM public.project_blueprints WHERE id = _blueprint_id FOR UPDATE;
  IF NOT FOUND OR _uid IS NULL OR _uid NOT IN (b.client_id, b.worker_id) THEN RAISE EXCEPTION 'Milestone plan not found'; END IF;
  IF b.status <> 'proposed' THEN RETURN b; END IF;
  IF _uid = b.client_id AND b.client_confirmed_at IS NULL THEN
    UPDATE public.project_blueprints SET client_confirmed_at = now(), client_confirmed_hash = blueprint_hash WHERE id = b.id RETURNING * INTO b;
  ELSIF _uid = b.worker_id AND b.worker_accepted_at IS NULL THEN
    UPDATE public.project_blueprints SET worker_accepted_at = now(), worker_accepted_hash = blueprint_hash WHERE id = b.id RETURNING * INTO b;
  END IF;
  IF b.client_confirmed_at IS NOT NULL AND b.worker_accepted_at IS NOT NULL AND b.client_confirmed_hash = b.blueprint_hash AND b.worker_accepted_hash = b.blueprint_hash THEN
    UPDATE public.project_blueprints SET status = 'agreed', agreed_at = now() WHERE id = b.id RETURNING * INTO b;
  END IF;
  RETURN b;
END $$;
REVOKE EXECUTE ON FUNCTION public.confirm_blueprint_internal(uuid, uuid) FROM public, anon, authenticated;

CREATE OR REPLACE FUNCTION public.confirm_blueprint(_blueprint_id uuid) RETURNS public.project_blueprints
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE uid uuid := (select auth.uid()); b public.project_blueprints;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Sign in to confirm the plan'; END IF;
  b := public.confirm_blueprint_internal(_blueprint_id, uid);
  PERFORM public.milestone_notify(CASE WHEN uid = b.client_id THEN b.worker_id ELSE b.client_id END, b.task_id, 'blueprint_ready',
    CASE WHEN b.status = 'agreed' THEN 'Both of you confirmed the milestone plan.' ELSE 'The other party confirmed the milestone plan. Your confirmation is needed.' END);
  RETURN b;
END $$;
REVOKE EXECUTE ON FUNCTION public.confirm_blueprint(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.confirm_blueprint(uuid) TO authenticated;

-- Agreeing to the existing Project Agreement also confirms the plan shown in it; a declined agreement voids it.
CREATE OR REPLACE FUNCTION public.sync_blueprint_with_agreement() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE bid uuid;
BEGIN
  SELECT id INTO bid FROM public.project_blueprints WHERE task_id = NEW.task_id AND status = 'proposed' AND worker_id = NEW.worker_id;
  IF bid IS NULL THEN RETURN NEW; END IF;
  IF NEW.status = 'declined' AND OLD.status <> 'declined' THEN
    UPDATE public.project_blueprints SET status = 'void' WHERE id = bid;
    RETURN NEW;
  END IF;
  IF NEW.client_agreed_at IS NOT NULL AND OLD.client_agreed_at IS NULL THEN PERFORM public.confirm_blueprint_internal(bid, NEW.client_id); END IF;
  IF NEW.worker_agreed_at IS NOT NULL AND OLD.worker_agreed_at IS NULL THEN PERFORM public.confirm_blueprint_internal(bid, NEW.worker_id); END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER task_agreements_sync_blueprint AFTER UPDATE ON public.task_agreements FOR EACH ROW EXECUTE FUNCTION public.sync_blueprint_with_agreement();

-- A task that goes back to open (worker declined, agreement declined) leaves its plan as void history.
CREATE OR REPLACE FUNCTION public.void_blueprint_on_reopen() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
BEGIN
  IF NEW.status = 'open' AND OLD.status <> 'open' THEN
    UPDATE public.project_blueprints SET status = 'void' WHERE task_id = NEW.id AND status IN ('proposed','agreed');
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER tasks_void_blueprint_on_reopen AFTER UPDATE OF status ON public.tasks FOR EACH ROW EXECUTE FUNCTION public.void_blueprint_on_reopen();

-- ===== Execution: submissions and reviews (never touch task status or money) =====
CREATE OR REPLACE FUNCTION public.submit_milestone(_milestone_id uuid, _note text, _url text) RETURNS public.blueprint_milestones
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE uid uuid := (select auth.uid()); m public.blueprint_milestones; b public.project_blueprints; t public.tasks; note text := btrim(coalesce(_note, '')); url text := nullif(btrim(coalesce(_url, '')), '');
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Sign in to submit'; END IF;
  SELECT * INTO m FROM public.blueprint_milestones WHERE id = _milestone_id FOR UPDATE;
  IF NOT FOUND OR m.worker_id <> uid THEN RAISE EXCEPTION 'Milestone not found'; END IF;
  SELECT * INTO b FROM public.project_blueprints WHERE id = m.blueprint_id;
  SELECT * INTO t FROM public.tasks WHERE id = m.task_id;
  IF b.status <> 'agreed' THEN RAISE EXCEPTION 'Both parties must confirm the milestone plan first'; END IF;
  IF t.locked_by IS DISTINCT FROM uid OR t.status NOT IN ('locked','submitted') THEN RAISE EXCEPTION 'Milestones can be submitted only while the task is in progress'; END IF;
  IF m.status NOT IN ('pending','revision_requested') THEN RAISE EXCEPTION 'This milestone is already submitted or verified'; END IF;
  IF length(note) < 10 OR length(note) > 4000 THEN RAISE EXCEPTION 'Describe what you completed (10 to 4000 characters)'; END IF;
  IF url IS NOT NULL AND NOT public.is_secure_link(url) THEN RAISE EXCEPTION 'The evidence link must start with https://'; END IF;
  INSERT INTO public.milestone_submissions(milestone_id, task_id, client_id, worker_id, version, note, evidence_url)
  VALUES (m.id, m.task_id, m.client_id, uid, coalesce((SELECT max(version) FROM public.milestone_submissions WHERE milestone_id = m.id), 0) + 1, note, url);
  UPDATE public.blueprint_milestones SET status = 'submitted' WHERE id = m.id RETURNING * INTO m;
  PERFORM public.milestone_notify(m.client_id, m.task_id, 'milestone_submitted', 'Milestone ' || m.sequence || ' ("' || m.title || '") was submitted for your review.');
  RETURN m;
END $$;
REVOKE EXECUTE ON FUNCTION public.submit_milestone(uuid, text, text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.submit_milestone(uuid, text, text) TO authenticated;

CREATE OR REPLACE FUNCTION public.review_milestone(_milestone_id uuid, _verify boolean, _feedback text) RETURNS public.blueprint_milestones
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE uid uuid := (select auth.uid()); m public.blueprint_milestones; t public.tasks; s public.milestone_submissions; fb text := nullif(btrim(coalesce(_feedback, '')), '');
BEGIN
  IF uid IS NULL OR _verify IS NULL THEN RAISE EXCEPTION 'Sign in and choose verify or request a revision'; END IF;
  SELECT * INTO m FROM public.blueprint_milestones WHERE id = _milestone_id FOR UPDATE;
  IF NOT FOUND OR m.client_id <> uid THEN RAISE EXCEPTION 'Milestone not found'; END IF;
  SELECT * INTO t FROM public.tasks WHERE id = m.task_id;
  IF t.status NOT IN ('locked','submitted') THEN RAISE EXCEPTION 'Milestones can be reviewed only while the task is in progress'; END IF;
  IF m.status <> 'submitted' THEN RAISE EXCEPTION 'There is no submission waiting for review'; END IF;
  SELECT * INTO s FROM public.milestone_submissions WHERE milestone_id = m.id ORDER BY version DESC LIMIT 1;
  IF length(coalesce(fb, '')) > 4000 THEN RAISE EXCEPTION 'Feedback is too long'; END IF;
  IF _verify THEN
    INSERT INTO public.milestone_reviews(submission_id, milestone_id, task_id, client_id, worker_id, decision, feedback, revision_round)
    VALUES (s.id, m.id, m.task_id, uid, m.worker_id, 'verified', fb, m.revision_rounds_used);
    UPDATE public.blueprint_milestones SET status = 'verified', verified_at = now() WHERE id = m.id RETURNING * INTO m;
    PERFORM public.milestone_notify(m.worker_id, m.task_id, 'milestone_reviewed', 'Milestone ' || m.sequence || ' ("' || m.title || '") was verified by the client.');
  ELSE
    IF fb IS NULL OR length(fb) < 10 THEN RAISE EXCEPTION 'Explain what must change against the acceptance criteria (at least 10 characters)'; END IF;
    IF m.revision_rounds_used >= public.milestone_revision_limit() THEN RAISE EXCEPTION 'Both included revision rounds are used. Verify the milestone or raise a dispute.'; END IF;
    INSERT INTO public.milestone_reviews(submission_id, milestone_id, task_id, client_id, worker_id, decision, feedback, revision_round)
    VALUES (s.id, m.id, m.task_id, uid, m.worker_id, 'revision_requested', fb, m.revision_rounds_used + 1);
    UPDATE public.blueprint_milestones SET status = 'revision_requested', revision_rounds_used = revision_rounds_used + 1 WHERE id = m.id RETURNING * INTO m;
    PERFORM public.milestone_notify(m.worker_id, m.task_id, 'milestone_reviewed', 'The client requested a revision on milestone ' || m.sequence || ' ("' || m.title || '").');
  END IF;
  RETURN m;
END $$;
REVOKE EXECUTE ON FUNCTION public.review_milestone(uuid, boolean, text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.review_milestone(uuid, boolean, text) TO authenticated;

-- ===== Dispute valuation: a suggestion only, never a payment =====
CREATE OR REPLACE FUNCTION public.milestone_valuation(_task_id uuid) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO '' AS $$
DECLARE uid uuid := (select auth.uid()); b public.project_blueprints;
BEGIN
  SELECT * INTO b FROM public.project_blueprints WHERE task_id = _task_id AND status IN ('agreed','proposed','void')
  ORDER BY (status = 'agreed') DESC, version DESC LIMIT 1;
  IF NOT FOUND THEN RETURN NULL; END IF;
  IF uid IS NULL OR NOT (uid IN (b.client_id, b.worker_id) OR public.is_admin()) THEN RAISE EXCEPTION 'Not allowed'; END IF;
  RETURN jsonb_build_object(
    'blueprint_id', b.id, 'version', b.version, 'status', b.status, 'blueprint_hash', b.blueprint_hash, 'budget_cents', b.budget_cents,
    'client_confirmed_at', b.client_confirmed_at, 'worker_accepted_at', b.worker_accepted_at,
    'suggested_worker_cents', (SELECT coalesce(sum(allocation_cents) FILTER (WHERE status = 'verified'), 0) FROM public.blueprint_milestones WHERE blueprint_id = b.id),
    'milestones', (SELECT jsonb_agg(jsonb_build_object('sequence', sequence, 'title', title, 'status', status, 'allocation_cents', allocation_cents,
        'completion', CASE WHEN status = 'verified' THEN 1 ELSE 0 END,
        'suggested_cents', CASE WHEN status = 'verified' THEN allocation_cents ELSE 0 END,
        'revision_rounds_used', revision_rounds_used,
        'submissions', (SELECT count(*) FROM public.milestone_submissions s WHERE s.milestone_id = bm.id)) ORDER BY sequence)
      FROM public.blueprint_milestones bm WHERE blueprint_id = b.id));
END $$;
REVOKE EXECUTE ON FUNCTION public.milestone_valuation(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.milestone_valuation(uuid) TO authenticated;