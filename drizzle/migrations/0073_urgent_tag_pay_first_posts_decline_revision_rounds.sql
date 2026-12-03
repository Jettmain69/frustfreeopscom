-- 1. Urgent / TaskDash tag ---------------------------------------------------
ALTER TABLE public.tasks ADD COLUMN urgent boolean NOT NULL DEFAULT false;

CREATE FUNCTION public.task_is_urgent(_urgent boolean, _deadline timestamptz, _posted timestamptz)
RETURNS boolean LANGUAGE sql IMMUTABLE SET search_path TO '' AS $$
  SELECT coalesce(_urgent,false) OR (_deadline IS NOT NULL AND _deadline - _posted < public.fast_task_window())
$$;

CREATE FUNCTION public.tag_urgent_task() RETURNS trigger LANGUAGE plpgsql SET search_path TO '' AS $$
BEGIN
  NEW.urgent := public.task_is_urgent(NEW.urgent, NEW.deadline, coalesce(NEW.created_at, now()));
  RETURN NEW;
END $$;
CREATE TRIGGER tag_urgent_task BEFORE INSERT ON public.tasks FOR EACH ROW EXECUTE FUNCTION public.tag_urgent_task();

CREATE OR REPLACE FUNCTION public.open_task_board(_fast boolean DEFAULT false)
 RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $function$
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
      'awaiting_decision',t.active_negotiation_id IS NOT NULL) ORDER BY t.created_at DESC, t.id)
    FROM public.tasks t
    LEFT JOIN public.profiles p ON p.user_id=t.client_id
    WHERE t.status='open' AND (t.deadline IS NULL OR t.deadline>now())
      AND (NOT is_worker OR t.client_id<>uid)
      AND NOT EXISTS(SELECT 1 FROM public.hidden_tasks h WHERE h.worker_id=uid AND h.task_id=t.id)
      AND public.task_is_urgent(t.urgent,t.deadline,t.created_at) = coalesce(_fast,false)), '[]'::jsonb);
END $function$;

CREATE OR REPLACE FUNCTION public.worker_task_feed()
 RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $function$
DECLARE uid uuid := (select auth.uid());
BEGIN
 IF uid IS NULL OR NOT EXISTS(SELECT 1 FROM public.user_roles WHERE user_id=uid AND role='worker') THEN RAISE EXCEPTION 'Workers only'; END IF;
 IF NOT public.worker_payout_verified(uid) THEN RAISE EXCEPTION 'Complete automated payout verification to start taking tasks.'; END IF;
 RETURN jsonb_build_object('tasks',coalesce((SELECT jsonb_agg(t ORDER BY t.created_at DESC,t.id) FROM public.tasks t WHERE t.status='open' AND t.client_id<>uid AND (t.deadline IS NULL OR t.deadline>now())
   AND NOT public.task_is_urgent(t.urgent,t.deadline,t.created_at)
   AND NOT EXISTS(SELECT 1 FROM public.hidden_tasks h WHERE h.worker_id=uid AND h.task_id=t.id)),'[]'::jsonb),
 'hidden_high_value_count',0,'config',public.plan_config());
END $function$;

-- 2. Pay first: the task is created only when Whop confirms the payment --------
CREATE TABLE public.pending_task_posts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id uuid NOT NULL REFERENCES public.profiles(user_id),
  title text NOT NULL,
  description text NOT NULL,
  category text NOT NULL,
  price numeric NOT NULL,
  platform_fee numeric NOT NULL,
  deadline timestamptz NOT NULL,
  tags text[] NOT NULL DEFAULT '{}',
  urgent boolean NOT NULL DEFAULT false,
  status text NOT NULL DEFAULT 'awaiting_payment' CHECK (status IN ('awaiting_payment','paid')),
  task_id uuid REFERENCES public.tasks(id),
  payment_reference text,
  created_at timestamptz NOT NULL DEFAULT now(),
  paid_at timestamptz
);
CREATE INDEX pending_task_posts_client_idx ON public.pending_task_posts (client_id, created_at DESC);
CREATE INDEX pending_task_posts_task_idx ON public.pending_task_posts (task_id);
GRANT SELECT ON public.pending_task_posts TO authenticated;
GRANT ALL ON public.pending_task_posts TO service_role;
ALTER TABLE public.pending_task_posts ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Clients read their own pending posts" ON public.pending_task_posts FOR SELECT TO authenticated USING (client_id = (select auth.uid()));

CREATE FUNCTION public.start_task_post(_title text, _description text, _category text, _price numeric, _deadline timestamptz, _tags text[] DEFAULT '{}', _urgent boolean DEFAULT false)
RETURNS public.pending_task_posts LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE uid uuid := (select auth.uid()); p public.pending_task_posts;
BEGIN
 IF uid IS NULL OR NOT EXISTS(SELECT 1 FROM public.user_roles WHERE user_id=uid AND role='client') THEN RAISE EXCEPTION 'Clients only'; END IF;
 IF EXISTS(SELECT 1 FROM public.profiles WHERE user_id=uid AND access_revoked) THEN RAISE EXCEPTION 'This account''s access has been revoked. Contact support.'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.profiles WHERE user_id=uid AND length(btrim(coalesce(business_name,''))) BETWEEN 2 AND 120 AND length(btrim(coalesce(typical_needs,''))) BETWEEN 3 AND 1000) THEN RAISE EXCEPTION 'Complete profile setup before posting a task'; END IF;
 IF length(btrim(coalesce(_title,''))) NOT BETWEEN 1 AND 140 OR length(btrim(coalesce(_description,''))) NOT BETWEEN 1 AND 5000 OR length(btrim(coalesce(_category,''))) NOT BETWEEN 1 AND 60 THEN RAISE EXCEPTION 'Complete all task details'; END IF;
 IF _price IS NULL OR _price::text IN ('NaN','Infinity','-Infinity') OR _price <= 0 OR _price >= 400 OR _price <> round(_price,2) THEN RAISE EXCEPTION 'Enter one fixed USD price under $400 with no more than two decimals'; END IF;
 IF _deadline IS NULL OR _deadline <= now() THEN RAISE EXCEPTION 'Choose a future deadline'; END IF;
 IF cardinality(coalesce(_tags,'{}'))>20 OR EXISTS(SELECT 1 FROM unnest(coalesce(_tags,'{}')) tag WHERE tag IS NULL OR length(btrim(tag)) NOT BETWEEN 1 AND 60) THEN RAISE EXCEPTION 'Use at most 20 tags, each 1 to 60 characters'; END IF;
 INSERT INTO public.pending_task_posts(client_id,title,description,category,price,platform_fee,deadline,tags,urgent)
 VALUES(uid,btrim(_title),btrim(_description),btrim(_category),_price,public.task_marketplace_fee(_price),_deadline,coalesce(_tags,'{}'),
        public.task_is_urgent(_urgent,_deadline,now()))
 RETURNING * INTO p;
 RETURN p;
END $$;
REVOKE EXECUTE ON FUNCTION public.start_task_post(text,text,text,numeric,timestamptz,text[],boolean) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.start_task_post(text,text,text,numeric,timestamptz,text[],boolean) TO authenticated, service_role;

-- A task that arrives already paid needs no saved card: the payment itself is the authorization.
CREATE OR REPLACE FUNCTION public.require_client_kyc()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $function$
BEGIN
 IF (TG_OP='INSERT' OR NEW.status IN ('pending_price_review','scheduling_open')) AND NOT EXISTS(SELECT 1 FROM public.profiles WHERE user_id=NEW.client_id AND length(btrim(coalesce(business_name,''))) BETWEEN 2 AND 120 AND length(btrim(coalesce(typical_needs,''))) BETWEEN 3 AND 1000) THEN RAISE EXCEPTION 'Complete profile setup before posting a task'; END IF;
 IF TG_OP='INSERT' AND NEW.paid_at IS NULL AND NOT EXISTS(SELECT 1 FROM public.profiles WHERE user_id=NEW.client_id AND payment_method_on_file) THEN RAISE EXCEPTION 'Authorize a payment method before posting a task'; END IF;
 RETURN NEW;
END $function$;

CREATE FUNCTION public.create_paid_task_internal(_post_id uuid, _amount numeric, _reference text)
RETURNS public.tasks LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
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
 RETURN t;
END $$;
REVOKE EXECUTE ON FUNCTION public.create_paid_task_internal(uuid,numeric,text) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_paid_task_internal(uuid,numeric,text) TO service_role;

-- 3. Notifications: work started (one time), revisions, worker declined -------
ALTER TABLE public.worker_notifications DROP CONSTRAINT worker_notifications_kind_check;
ALTER TABLE public.worker_notifications ADD CONSTRAINT worker_notifications_kind_check CHECK (kind = ANY (ARRAY['premium_match','premium_selected','direct_selected','deadline_half','deadline_24h','deadline_2h','call_booked','budget_proposed','agreement_ready','task_cancelled','not_a_fit','work_submitted','worker_interested','worker_assigned','meeting_link','work_started','revision_requested','revision_responded','revision_decided','worker_declined']));

CREATE FUNCTION public.notify_task_collaboration() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
BEGIN
 -- Shown once per person per task, when client and worker are confirmed to work together.
 IF NEW.status='locked' AND NEW.locked_by IS NOT NULL AND (OLD.status<>'locked' OR OLD.locked_by IS DISTINCT FROM NEW.locked_by) THEN
   INSERT INTO public.worker_notifications(worker_id,task_id,kind,title,body) VALUES
    (NEW.locked_by,NEW.id,'work_started',NEW.title,'Share the project details, links, and files here. We recommend recording any meetings and logging work updates — this can help resolve disputes if one arises.'),
    (NEW.client_id,NEW.id,'work_started',NEW.title,'Share the project details, links, and files here. We recommend recording any meetings and logging work updates — this can help resolve disputes if one arises.')
   ON CONFLICT(worker_id,task_id,kind) DO NOTHING;
 END IF;
 IF NEW.status='locked' AND NEW.locked_by IS NOT NULL AND NEW.revision_note IS NOT NULL AND NEW.revision_note IS DISTINCT FROM OLD.revision_note THEN
   INSERT INTO public.worker_notifications(worker_id,task_id,kind,title,body) VALUES
    (NEW.locked_by,NEW.id,'revision_requested',NEW.title,'The client asked for a revision. Open the task to see what is needed.')
   ON CONFLICT(worker_id,task_id,kind) DO UPDATE SET read_at=NULL, created_at=now(), body=EXCLUDED.body;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER notify_task_collaboration AFTER UPDATE ON public.tasks FOR EACH ROW EXECUTE FUNCTION public.notify_task_collaboration();

-- 4. Workers can decline ------------------------------------------------------
CREATE FUNCTION public.worker_decline_task(_task_id uuid) RETURNS public.tasks LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE uid uuid := (select auth.uid()); t public.tasks;
BEGIN
 IF uid IS NULL THEN RAISE EXCEPTION 'Sign in first'; END IF;
 SELECT * INTO t FROM public.tasks WHERE id=_task_id FOR UPDATE;
 IF NOT FOUND OR t.locked_by IS DISTINCT FROM uid OR t.status<>'locked' THEN RAISE EXCEPTION 'This task is not assigned to you'; END IF;
 IF EXISTS(SELECT 1 FROM public.submissions s WHERE s.task_id=t.id AND s.worker_id=uid) THEN RAISE EXCEPTION 'You have already submitted work on this task, so it can no longer be declined'; END IF;
 UPDATE public.tasks SET status='open', locked_by=NULL, locked_at=NULL, lock_expires_at=NULL, premium_selected_worker_id=NULL, revision_note=NULL WHERE id=t.id RETURNING * INTO t;
 INSERT INTO public.worker_notifications(worker_id,task_id,kind,title,body)
 VALUES(t.client_id,t.id,'worker_declined',t.title,'The assigned worker declined this task. It is open to other workers again.')
 ON CONFLICT(worker_id,task_id,kind) DO UPDATE SET read_at=NULL, created_at=now(), body=EXCLUDED.body;
 RETURN t;
END $$;
REVOKE EXECUTE ON FUNCTION public.worker_decline_task(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.worker_decline_task(uuid) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.respond_task_agreement(_agreement_id uuid, _agree boolean)
 RETURNS task_agreements LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $function$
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
  -- Tell the other side the task is open again.
  INSERT INTO public.worker_notifications(worker_id,task_id,kind,title,body)
  VALUES(CASE WHEN uid=a.worker_id THEN a.client_id ELSE a.worker_id END,t.id,'worker_declined',t.title,
         CASE WHEN uid=a.worker_id THEN 'The worker declined this task. It is open to other workers again.' ELSE 'The client declined the agreement. The task is open again.' END)
  ON CONFLICT(worker_id,task_id,kind) DO UPDATE SET read_at=NULL, created_at=now(), body=EXCLUDED.body;
  RETURN a;
 END IF;
 IF uid=a.client_id THEN UPDATE public.task_agreements SET client_agreed_at=coalesce(client_agreed_at,now()) WHERE id=a.id RETURNING * INTO a;
 ELSE UPDATE public.task_agreements SET worker_agreed_at=coalesce(worker_agreed_at,now()) WHERE id=a.id RETURNING * INTO a; END IF;
 IF a.client_agreed_at IS NOT NULL AND a.worker_agreed_at IS NOT NULL THEN
  IF t.paid_at IS NULL OR t.payment_reference IS NULL THEN RAISE EXCEPTION 'Payment must be confirmed before work starts'; END IF;
  IF NOT public.worker_payout_verified(a.worker_id) THEN RAISE EXCEPTION 'Worker payout verification is required'; END IF;
  UPDATE public.task_agreements SET status='accepted',decided_at=now() WHERE id=a.id RETURNING * INTO a;
  UPDATE public.tasks SET status='locked',locked_by=a.worker_id,locked_at=now(),
   lock_expires_at=CASE WHEN a.source='scheduled' AND t.deadline>now()+interval '24 hours' THEN t.deadline
                        ELSE now()+CASE WHEN t.price<20 THEN interval '2 hours' ELSE interval '24 hours' END END
  WHERE id=t.id;
  INSERT INTO public.worker_notifications(worker_id,task_id,kind,title,body) VALUES(a.worker_id,t.id,'direct_selected',t.title,'Both parties agreed. The task is locked to you and your work timer has started.') ON CONFLICT(worker_id,task_id,kind) DO NOTHING;
 END IF;
 RETURN a;
END $function$;

-- 6. Revision rounds ----------------------------------------------------------
CREATE TABLE public.revision_rounds (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  task_id uuid NOT NULL REFERENCES public.tasks(id),
  client_id uuid NOT NULL REFERENCES public.profiles(user_id),
  worker_id uuid NOT NULL REFERENCES public.profiles(user_id),
  request_note text NOT NULL,
  status text NOT NULL DEFAULT 'requested' CHECK (status IN ('requested','responded','approved','declined')),
  response_note text,
  response_url text,
  decision_note text,
  created_at timestamptz NOT NULL DEFAULT now(),
  responded_at timestamptz,
  decided_at timestamptz
);
CREATE INDEX revision_rounds_task_idx ON public.revision_rounds (task_id, created_at DESC);
CREATE INDEX revision_rounds_client_idx ON public.revision_rounds (client_id);
CREATE INDEX revision_rounds_worker_idx ON public.revision_rounds (worker_id);
CREATE UNIQUE INDEX revision_rounds_one_open_idx ON public.revision_rounds (task_id) WHERE status IN ('requested','responded');
GRANT SELECT ON public.revision_rounds TO authenticated;
GRANT ALL ON public.revision_rounds TO service_role;
ALTER TABLE public.revision_rounds ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Participants and staff read revision rounds" ON public.revision_rounds FOR SELECT TO authenticated
USING (client_id = (select auth.uid()) OR worker_id = (select auth.uid()) OR (select public.is_admin()));

CREATE FUNCTION public.request_revision_round(_task_id uuid, _note text) RETURNS public.revision_rounds LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE uid uuid := (select auth.uid()); c text := NULLIF(btrim(coalesce(_note,'')),''); t public.tasks; r public.revision_rounds;
BEGIN
 IF uid IS NULL THEN RAISE EXCEPTION 'Sign in first'; END IF;
 IF EXISTS(SELECT 1 FROM public.profiles WHERE user_id=uid AND access_revoked) THEN RAISE EXCEPTION 'This account''s access has been revoked. Contact support.'; END IF;
 IF c IS NULL OR length(c) > 2000 THEN RAISE EXCEPTION 'Explain what needs to change (up to 2000 characters)'; END IF;
 SELECT * INTO t FROM public.tasks WHERE id=_task_id AND client_id=uid FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Task not found'; END IF;
 IF t.status<>'approved' OR t.locked_by IS NULL THEN RAISE EXCEPTION 'A revision round opens once the work has been submitted and approved'; END IF;
 IF EXISTS(SELECT 1 FROM public.revision_rounds WHERE task_id=t.id AND status IN ('requested','responded')) THEN RAISE EXCEPTION 'Finish the current revision round before starting another'; END IF;
 INSERT INTO public.revision_rounds(task_id,client_id,worker_id,request_note) VALUES(t.id,t.client_id,t.locked_by,c) RETURNING * INTO r;
 INSERT INTO public.worker_notifications(worker_id,task_id,kind,title,body)
 VALUES(t.locked_by,t.id,'revision_requested',t.title,'The client asked for a revision. Open the Revision Round tab on this task to respond.')
 ON CONFLICT(worker_id,task_id,kind) DO UPDATE SET read_at=NULL, created_at=now(), body=EXCLUDED.body;
 RETURN r;
END $$;

CREATE FUNCTION public.respond_revision_round(_round_id uuid, _note text, _url text DEFAULT NULL) RETURNS public.revision_rounds LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE uid uuid := (select auth.uid()); c text := NULLIF(btrim(coalesce(_note,'')),''); u text := NULLIF(btrim(coalesce(_url,'')),''); r public.revision_rounds; title text;
BEGIN
 IF uid IS NULL THEN RAISE EXCEPTION 'Sign in first'; END IF;
 IF EXISTS(SELECT 1 FROM public.profiles WHERE user_id=uid AND access_revoked) THEN RAISE EXCEPTION 'This account''s access has been revoked. Contact support.'; END IF;
 IF c IS NULL OR length(c) > 2000 THEN RAISE EXCEPTION 'Write your response (up to 2000 characters)'; END IF;
 IF u IS NOT NULL AND (NOT public.is_secure_link(u) OR length(u) > 500) THEN RAISE EXCEPTION 'Links must start with https://'; END IF;
 SELECT * INTO r FROM public.revision_rounds WHERE id=_round_id AND worker_id=uid FOR UPDATE;
 IF NOT FOUND OR r.status<>'requested' THEN RAISE EXCEPTION 'This revision request is not waiting for your response'; END IF;
 UPDATE public.revision_rounds SET status='responded', response_note=c, response_url=u, responded_at=now() WHERE id=r.id RETURNING * INTO r;
 SELECT t.title INTO title FROM public.tasks t WHERE t.id=r.task_id;
 INSERT INTO public.worker_notifications(worker_id,task_id,kind,title,body) VALUES
  (r.client_id,r.task_id,'revision_responded',title,'The worker responded to your revision request. Open the Revision Round tab to approve or decline it.'),
  (r.worker_id,r.task_id,'revision_responded',title,'Your revision response was sent. The client will approve or decline it.')
 ON CONFLICT(worker_id,task_id,kind) DO UPDATE SET read_at=NULL, created_at=now(), body=EXCLUDED.body;
 RETURN r;
END $$;

CREATE FUNCTION public.close_revision_round(_round_id uuid, _approve boolean, _note text DEFAULT NULL) RETURNS public.revision_rounds LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE uid uuid := (select auth.uid()); c text := NULLIF(btrim(coalesce(_note,'')),''); r public.revision_rounds; title text;
BEGIN
 IF uid IS NULL OR _approve IS NULL THEN RAISE EXCEPTION 'Sign in and choose approve or decline'; END IF;
 IF EXISTS(SELECT 1 FROM public.profiles WHERE user_id=uid AND access_revoked) THEN RAISE EXCEPTION 'This account''s access has been revoked. Contact support.'; END IF;
 IF c IS NOT NULL AND length(c) > 2000 THEN RAISE EXCEPTION 'Keep the note under 2000 characters'; END IF;
 SELECT * INTO r FROM public.revision_rounds WHERE id=_round_id AND client_id=uid FOR UPDATE;
 IF NOT FOUND OR r.status<>'responded' THEN RAISE EXCEPTION 'This revision is not waiting for your decision'; END IF;
 UPDATE public.revision_rounds SET status=CASE WHEN _approve THEN 'approved' ELSE 'declined' END, decision_note=c, decided_at=now() WHERE id=r.id RETURNING * INTO r;
 SELECT t.title INTO title FROM public.tasks t WHERE t.id=r.task_id;
 INSERT INTO public.worker_notifications(worker_id,task_id,kind,title,body) VALUES
  (r.worker_id,r.task_id,'revision_decided',title,CASE WHEN _approve THEN 'The client approved your revision.' ELSE 'The client declined your revision. See the Revision Round tab for details.' END),
  (r.client_id,r.task_id,'revision_decided',title,CASE WHEN _approve THEN 'You approved the revision.' ELSE 'You declined the revision.' END)
 ON CONFLICT(worker_id,task_id,kind) DO UPDATE SET read_at=NULL, created_at=now(), body=EXCLUDED.body;
 RETURN r;
END $$;

REVOKE EXECUTE ON FUNCTION public.request_revision_round(uuid,text) FROM public, anon;
REVOKE EXECUTE ON FUNCTION public.respond_revision_round(uuid,text,text) FROM public, anon;
REVOKE EXECUTE ON FUNCTION public.close_revision_round(uuid,boolean,text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.request_revision_round(uuid,text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.respond_revision_round(uuid,text,text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.close_revision_round(uuid,boolean,text) TO authenticated, service_role;