ALTER TABLE public.worker_notifications DROP CONSTRAINT worker_notifications_kind_check;
ALTER TABLE public.worker_notifications ADD CONSTRAINT worker_notifications_kind_check CHECK (kind = ANY (ARRAY['premium_match','premium_selected','direct_selected','deadline_half','deadline_24h','deadline_2h','call_booked','budget_proposed','agreement_ready','task_cancelled','not_a_fit','work_submitted','worker_interested','worker_assigned','meeting_link','work_started','revision_requested','revision_responded','revision_decided','worker_declined','new_message','dispute_opened','blueprint_ready','milestone_submitted','milestone_reviewed','recording_added','reopen_requested','reopen_offer','reopen_agreed','reopen_declined']));
ALTER TABLE public.task_agreements DROP CONSTRAINT task_agreements_source_check;
ALTER TABLE public.task_agreements ADD CONSTRAINT task_agreements_source_check CHECK (source = ANY (ARRAY['standard','rated_selection','scheduled','reopen']));

-- Meeting recordings ---------------------------------------------------------
CREATE TABLE public.task_recordings(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 task_id uuid NOT NULL REFERENCES public.tasks(id),
 user_id uuid NOT NULL,
 party text NOT NULL CHECK (party IN ('client','worker')),
 url text NOT NULL,
 label text,
 created_at timestamptz NOT NULL DEFAULT now());
GRANT SELECT ON public.task_recordings TO authenticated;
GRANT ALL ON public.task_recordings TO service_role;
ALTER TABLE public.task_recordings ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Task participants and staff read recordings" ON public.task_recordings FOR SELECT TO authenticated USING ((SELECT public.can_read_task_thread(task_id)));
CREATE INDEX task_recordings_task_idx ON public.task_recordings(task_id, created_at);
CREATE TRIGGER preserve_task_recordings BEFORE DELETE OR UPDATE ON public.task_recordings FOR EACH ROW EXECUTE FUNCTION public.preserve_audit_evidence();

CREATE OR REPLACE FUNCTION public.add_task_recording(_task_id uuid, _url text, _label text DEFAULT NULL)
RETURNS public.task_recordings LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE uid uuid := (select auth.uid()); t public.tasks; u text := btrim(coalesce(_url,'')); l text := NULLIF(btrim(coalesce(_label,'')),''); r public.task_recordings;
BEGIN
 IF uid IS NULL THEN RAISE EXCEPTION 'Sign in first'; END IF;
 IF EXISTS(SELECT 1 FROM public.profiles WHERE user_id=uid AND access_revoked) THEN RAISE EXCEPTION 'This account''s access has been revoked. Contact support.'; END IF;
 IF NOT public.is_secure_link(u) OR length(u) > 500 THEN RAISE EXCEPTION 'Enter a link that starts with https://'; END IF;
 IF length(l) > 120 THEN RAISE EXCEPTION 'Keep the title under 120 characters'; END IF;
 SELECT * INTO t FROM public.tasks WHERE id=_task_id;
 IF NOT FOUND OR t.locked_by IS NULL OR uid NOT IN (t.client_id, t.locked_by) OR t.status::text NOT IN ('locked','submitted','approved','disputed','resolved') THEN
  RAISE EXCEPTION 'Recordings can be added by the client and the assigned worker once work has started';
 END IF;
 IF (SELECT count(*) FROM public.task_recordings WHERE task_id=t.id) >= 50 THEN RAISE EXCEPTION 'Recording limit reached for this task'; END IF;
 INSERT INTO public.task_recordings(task_id,user_id,party,url,label) VALUES(t.id,uid,CASE WHEN uid=t.client_id THEN 'client' ELSE 'worker' END,u,l) RETURNING * INTO r;
 PERFORM public.milestone_notify(CASE WHEN uid=t.client_id THEN t.locked_by ELSE t.client_id END, t.id, 'recording_added', 'A meeting recording link was added to this task.');
 RETURN r;
END $$;
REVOKE EXECUTE ON FUNCTION public.add_task_recording(uuid,text,text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.add_task_recording(uuid,text,text) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.admin_task_detail(_task_id uuid)
 RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO '' AS $function$
BEGIN
 IF NOT (select public.is_admin()) THEN RAISE EXCEPTION 'Admins only'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.tasks WHERE id=_task_id) THEN RAISE EXCEPTION 'Task not found'; END IF;
 RETURN jsonb_build_object(
 'submissions', COALESCE((SELECT jsonb_agg(to_jsonb(s) || jsonb_build_object('worker_name',p.name) ORDER BY s.submitted_at,s.id) FROM public.submissions s LEFT JOIN public.profiles p ON p.user_id=s.worker_id WHERE s.task_id=_task_id),'[]'::jsonb),
 'messages', COALESCE((SELECT jsonb_agg(to_jsonb(m) ORDER BY m.created_at,m.id) FROM public.task_messages m WHERE m.task_id=_task_id),'[]'::jsonb),
 'resolution', (SELECT to_jsonb(r) FROM public.dispute_resolutions r WHERE r.task_id=_task_id),
 'recordings', COALESCE((SELECT jsonb_agg(to_jsonb(r) ORDER BY r.created_at,r.id) FROM public.task_recordings r WHERE r.task_id=_task_id),'[]'::jsonb),
 'events', COALESCE((SELECT jsonb_agg(to_jsonb(e) ORDER BY e.created_at,e.id) FROM public.task_events e WHERE e.task_id=_task_id),'[]'::jsonb));
END; $function$;

-- Re-opening a finished task with the same worker ----------------------------
ALTER TABLE public.pending_task_posts ADD COLUMN IF NOT EXISTS reopen_request_id uuid;
CREATE TABLE public.task_reopen_requests(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 task_id uuid NOT NULL REFERENCES public.tasks(id),
 client_id uuid NOT NULL,
 worker_id uuid NOT NULL,
 scope text NOT NULL,
 status text NOT NULL DEFAULT 'awaiting_worker' CHECK (status IN ('awaiting_worker','negotiating','agreed','funded','declined')),
 amount numeric,
 amount_by uuid,
 post_id uuid REFERENCES public.pending_task_posts(id),
 new_task_id uuid REFERENCES public.tasks(id),
 declined_by uuid,
 created_at timestamptz NOT NULL DEFAULT now(),
 decided_at timestamptz);
GRANT SELECT ON public.task_reopen_requests TO authenticated;
GRANT ALL ON public.task_reopen_requests TO service_role;
ALTER TABLE public.task_reopen_requests ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Participants and staff read reopen requests" ON public.task_reopen_requests FOR SELECT TO authenticated
 USING (client_id = (SELECT auth.uid()) OR worker_id = (SELECT auth.uid()) OR (SELECT public.is_admin()));
CREATE UNIQUE INDEX task_reopen_one_active ON public.task_reopen_requests(task_id) WHERE status IN ('awaiting_worker','negotiating','agreed');
CREATE INDEX task_reopen_task_idx ON public.task_reopen_requests(task_id, created_at DESC);
CREATE INDEX task_reopen_worker_idx ON public.task_reopen_requests(worker_id);
CREATE INDEX task_reopen_client_idx ON public.task_reopen_requests(client_id);

CREATE TABLE public.task_reopen_offers(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 request_id uuid NOT NULL REFERENCES public.task_reopen_requests(id),
 client_id uuid NOT NULL,
 worker_id uuid NOT NULL,
 proposed_by uuid NOT NULL,
 amount numeric NOT NULL CHECK (amount > 0),
 note text,
 created_at timestamptz NOT NULL DEFAULT now());
GRANT SELECT ON public.task_reopen_offers TO authenticated;
GRANT ALL ON public.task_reopen_offers TO service_role;
ALTER TABLE public.task_reopen_offers ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Participants and staff read reopen offers" ON public.task_reopen_offers FOR SELECT TO authenticated
 USING (client_id = (SELECT auth.uid()) OR worker_id = (SELECT auth.uid()) OR (SELECT public.is_admin()));
CREATE INDEX task_reopen_offers_request_idx ON public.task_reopen_offers(request_id, created_at);
CREATE TRIGGER preserve_task_reopen_offers BEFORE DELETE OR UPDATE ON public.task_reopen_offers FOR EACH ROW EXECUTE FUNCTION public.preserve_audit_evidence();

CREATE OR REPLACE FUNCTION public.request_task_reopen(_task_id uuid, _scope text)
RETURNS public.task_reopen_requests LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE uid uuid := (select auth.uid()); t public.tasks; s text := btrim(coalesce(_scope,'')); r public.task_reopen_requests;
BEGIN
 IF uid IS NULL THEN RAISE EXCEPTION 'Sign in first'; END IF;
 IF EXISTS(SELECT 1 FROM public.profiles WHERE user_id=uid AND access_revoked) THEN RAISE EXCEPTION 'This account''s access has been revoked. Contact support.'; END IF;
 SELECT * INTO t FROM public.tasks WHERE id=_task_id FOR UPDATE;
 IF NOT FOUND OR t.client_id <> uid THEN RAISE EXCEPTION 'Task not found'; END IF;
 IF t.status::text NOT IN ('approved','resolved') OR t.locked_by IS NULL THEN RAISE EXCEPTION 'Only a finished task can be re-opened with its worker'; END IF;
 IF length(s) NOT BETWEEN 100 AND 5000 THEN RAISE EXCEPTION 'Describe the updates in detail (100 to 5,000 characters) so a milestone plan can be prepared'; END IF;
 IF EXISTS(SELECT 1 FROM public.task_reopen_requests WHERE task_id=t.id AND status IN ('awaiting_worker','negotiating','agreed')) THEN RAISE EXCEPTION 'There is already an open request for this task'; END IF;
 INSERT INTO public.task_reopen_requests(task_id,client_id,worker_id,scope) VALUES(t.id,uid,t.locked_by,s) RETURNING * INTO r;
 PERFORM public.milestone_notify(t.locked_by, t.id, 'reopen_requested', 'The client would like more updates on this task. Open it to read the scope and name your price.');
 RETURN r;
END $$;

CREATE OR REPLACE FUNCTION public.propose_reopen_price(_request_id uuid, _amount numeric, _note text DEFAULT NULL)
RETURNS public.task_reopen_requests LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE uid uuid := (select auth.uid()); r public.task_reopen_requests; n text := NULLIF(btrim(coalesce(_note,'')),'');
BEGIN
 SELECT * INTO r FROM public.task_reopen_requests WHERE id=_request_id FOR UPDATE;
 IF NOT FOUND OR uid IS NULL OR uid NOT IN (r.client_id, r.worker_id) THEN RAISE EXCEPTION 'Request not found'; END IF;
 IF r.status NOT IN ('awaiting_worker','negotiating') THEN RAISE EXCEPTION 'This request is no longer open for offers'; END IF;
 IF r.status='awaiting_worker' AND uid <> r.worker_id THEN RAISE EXCEPTION 'The worker names the first price'; END IF;
 IF r.status='negotiating' AND r.amount_by = uid THEN RAISE EXCEPTION 'Wait for the other side to answer your offer'; END IF;
 IF _amount IS NULL OR _amount::text IN ('NaN','Infinity','-Infinity') OR _amount <= 0 OR _amount >= 400 OR _amount <> round(_amount,2) THEN RAISE EXCEPTION 'Enter one USD price under $400 with no more than two decimals'; END IF;
 IF length(n) > 1000 THEN RAISE EXCEPTION 'Keep the note under 1,000 characters'; END IF;
 INSERT INTO public.task_reopen_offers(request_id,client_id,worker_id,proposed_by,amount,note) VALUES(r.id,r.client_id,r.worker_id,uid,_amount,n);
 UPDATE public.task_reopen_requests SET status='negotiating', amount=_amount, amount_by=uid WHERE id=r.id RETURNING * INTO r;
 PERFORM public.milestone_notify(CASE WHEN uid=r.client_id THEN r.worker_id ELSE r.client_id END, r.task_id, 'reopen_offer', 'A new price was offered for the extra updates. Open the task to accept it or make a counter-offer.');
 RETURN r;
END $$;

CREATE OR REPLACE FUNCTION public.accept_reopen_price(_request_id uuid)
RETURNS public.task_reopen_requests LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE uid uuid := (select auth.uid()); r public.task_reopen_requests;
BEGIN
 SELECT * INTO r FROM public.task_reopen_requests WHERE id=_request_id FOR UPDATE;
 IF NOT FOUND OR uid IS NULL OR uid NOT IN (r.client_id, r.worker_id) THEN RAISE EXCEPTION 'Request not found'; END IF;
 IF r.status <> 'negotiating' OR r.amount IS NULL THEN RAISE EXCEPTION 'There is no offer to accept'; END IF;
 IF r.amount_by = uid THEN RAISE EXCEPTION 'The other side has to accept your offer'; END IF;
 UPDATE public.task_reopen_requests SET status='agreed', decided_at=now() WHERE id=r.id RETURNING * INTO r;
 PERFORM public.milestone_notify(r.client_id, r.task_id, 'reopen_agreed', 'The price for the extra updates is agreed. Review the milestones and pay to start the work.');
 PERFORM public.milestone_notify(r.worker_id, r.task_id, 'reopen_agreed', 'The price for the extra updates is agreed. The task starts once the client pays.');
 RETURN r;
END $$;

CREATE OR REPLACE FUNCTION public.decline_task_reopen(_request_id uuid)
RETURNS public.task_reopen_requests LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE uid uuid := (select auth.uid()); r public.task_reopen_requests;
BEGIN
 SELECT * INTO r FROM public.task_reopen_requests WHERE id=_request_id FOR UPDATE;
 IF NOT FOUND OR uid IS NULL OR uid NOT IN (r.client_id, r.worker_id) THEN RAISE EXCEPTION 'Request not found'; END IF;
 IF r.status NOT IN ('awaiting_worker','negotiating','agreed') THEN RAISE EXCEPTION 'This request is already closed'; END IF;
 UPDATE public.task_reopen_requests SET status='declined', declined_by=uid, decided_at=now() WHERE id=r.id RETURNING * INTO r;
 PERFORM public.milestone_notify(CASE WHEN uid=r.client_id THEN r.worker_id ELSE r.client_id END, r.task_id, 'reopen_declined',
  CASE WHEN uid=r.client_id THEN 'The client withdrew the request for extra updates.' ELSE 'The worker declined the request for extra updates.' END);
 RETURN r;
END $$;

CREATE OR REPLACE FUNCTION public.start_reopen_post(_request_id uuid, _deadline timestamptz)
RETURNS public.pending_task_posts LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE uid uuid := (select auth.uid()); r public.task_reopen_requests; t public.tasks; p public.pending_task_posts;
BEGIN
 SELECT * INTO r FROM public.task_reopen_requests WHERE id=_request_id FOR UPDATE;
 IF NOT FOUND OR uid IS NULL OR r.client_id <> uid THEN RAISE EXCEPTION 'Request not found'; END IF;
 IF r.status <> 'agreed' THEN RAISE EXCEPTION 'Both sides must accept a price before payment'; END IF;
 IF r.post_id IS NOT NULL THEN SELECT * INTO p FROM public.pending_task_posts WHERE id=r.post_id; RETURN p; END IF;
 IF _deadline IS NULL OR _deadline <= now() THEN RAISE EXCEPTION 'Choose a future deadline'; END IF;
 SELECT * INTO t FROM public.tasks WHERE id=r.task_id;
 INSERT INTO public.pending_task_posts(client_id,title,description,category,price,platform_fee,deadline,tags,urgent,reopen_request_id)
 VALUES(uid,left('Updates: '||t.title,140),r.scope,t.category,r.amount,public.task_marketplace_fee(r.amount),_deadline,coalesce(t.tags,'{}'),false,r.id)
 RETURNING * INTO p;
 UPDATE public.task_reopen_requests SET post_id=p.id WHERE id=r.id;
 RETURN p;
END $$;

REVOKE EXECUTE ON FUNCTION public.request_task_reopen(uuid,text), public.propose_reopen_price(uuid,numeric,text), public.accept_reopen_price(uuid), public.decline_task_reopen(uuid), public.start_reopen_post(uuid,timestamptz) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.request_task_reopen(uuid,text), public.propose_reopen_price(uuid,numeric,text), public.accept_reopen_price(uuid), public.decline_task_reopen(uuid), public.start_reopen_post(uuid,timestamptz) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.create_paid_task_internal(_post_id uuid, _amount numeric, _reference text)
 RETURNS public.tasks LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $function$
DECLARE p public.pending_task_posts; t public.tasks; r public.task_reopen_requests; a public.task_agreements;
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
 -- A re-opened task goes straight to the same worker's Project Agreement instead of Home. The client already agreed by paying.
 IF p.reopen_request_id IS NOT NULL THEN
   BEGIN
     SELECT * INTO r FROM public.task_reopen_requests WHERE id=p.reopen_request_id FOR UPDATE;
     IF FOUND AND r.status='agreed' THEN
       a := public.create_task_agreement_internal(t.id, r.worker_id, 'reopen');
       UPDATE public.task_agreements SET client_agreed_at=now() WHERE id=a.id;
       UPDATE public.task_reopen_requests SET status='funded', new_task_id=t.id WHERE id=r.id;
       SELECT * INTO t FROM public.tasks WHERE id=t.id;
     END IF;
   EXCEPTION WHEN OTHERS THEN
     RAISE WARNING 'Re-opened task % could not be sent to its worker: %', t.id, SQLERRM;
   END;
 END IF;
 RETURN t;
END $function$;

-- DTO (Door to Opportunities) waitlist ----------------------------------------
INSERT INTO public.platform_config(key, enabled, description) VALUES('dto_waitlist_open', false, 'Lets workers join the Door to Opportunities waitlist') ON CONFLICT (key) DO NOTHING;
DROP POLICY "Signed-in members can read platform flags" ON public.platform_config;
CREATE POLICY "Signed-in members can read platform flags" ON public.platform_config FOR SELECT TO authenticated
 USING ((SELECT auth.uid()) IS NOT NULL AND key IN ('high_value_tasks_enabled','dto_waitlist_open'));

CREATE TABLE public.dto_waitlist(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 user_id uuid NOT NULL UNIQUE,
 email text NOT NULL,
 phone_country_code text NOT NULL,
 phone text NOT NULL,
 intro text NOT NULL,
 can_work_on text NOT NULL,
 experience text NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now());
GRANT SELECT ON public.dto_waitlist TO authenticated;
GRANT ALL ON public.dto_waitlist TO service_role;
ALTER TABLE public.dto_waitlist ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Members read their own waitlist entry, staff read all" ON public.dto_waitlist FOR SELECT TO authenticated
 USING (user_id = (SELECT auth.uid()) OR (SELECT public.is_admin()));

CREATE OR REPLACE FUNCTION public.join_dto_waitlist(_email text, _country_code text, _phone text, _intro text, _can_work_on text, _experience text)
RETURNS public.dto_waitlist LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE uid uuid := (select auth.uid()); e text := lower(btrim(coalesce(_email,''))); cc text := btrim(coalesce(_country_code,'')); ph text := regexp_replace(coalesce(_phone,''),'[\s()-]','','g'); w public.dto_waitlist;
BEGIN
 IF uid IS NULL OR NOT EXISTS(SELECT 1 FROM public.user_roles WHERE user_id=uid AND role='worker') THEN RAISE EXCEPTION 'The waitlist is for workers'; END IF;
 IF NOT public.feature_enabled('dto_waitlist_open') THEN RAISE EXCEPTION 'The waitlist is not open yet. It is coming soon.'; END IF;
 IF EXISTS(SELECT 1 FROM public.profiles WHERE user_id=uid AND access_revoked) THEN RAISE EXCEPTION 'This account''s access has been revoked. Contact support.'; END IF;
 IF e !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' OR length(e) > 255 THEN RAISE EXCEPTION 'Enter a valid email address'; END IF;
 IF cc !~ '^\+[0-9]{1,4}$' THEN RAISE EXCEPTION 'Choose a country code, such as +91'; END IF;
 IF ph !~ '^[0-9]{4,15}$' THEN RAISE EXCEPTION 'Enter a phone number using digits only'; END IF;
 IF length(btrim(coalesce(_intro,''))) NOT BETWEEN 20 AND 2000 OR length(btrim(coalesce(_can_work_on,''))) NOT BETWEEN 10 AND 2000 OR length(btrim(coalesce(_experience,''))) NOT BETWEEN 10 AND 2000 THEN
  RAISE EXCEPTION 'Fill in your introduction, what you can work on and your experience';
 END IF;
 IF EXISTS(SELECT 1 FROM public.dto_waitlist WHERE user_id=uid) THEN RAISE EXCEPTION 'You are already on the waitlist'; END IF;
 INSERT INTO public.dto_waitlist(user_id,email,phone_country_code,phone,intro,can_work_on,experience)
 VALUES(uid,e,cc,ph,btrim(_intro),btrim(_can_work_on),btrim(_experience)) RETURNING * INTO w;
 RETURN w;
END $$;
REVOKE EXECUTE ON FUNCTION public.join_dto_waitlist(text,text,text,text,text,text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.join_dto_waitlist(text,text,text,text,text,text) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.admin_dto_waitlist()
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO '' AS $$
BEGIN
 IF NOT public.is_admin() THEN RAISE EXCEPTION 'Admins only'; END IF;
 RETURN coalesce((SELECT jsonb_agg(x ORDER BY x.created_at) FROM (
  SELECT w.id, w.user_id, p.name, w.email, w.phone_country_code, w.phone, w.intro, w.can_work_on, w.experience, w.created_at
  FROM public.dto_waitlist w LEFT JOIN public.profiles p ON p.user_id=w.user_id ORDER BY w.created_at LIMIT 1000) x), '[]'::jsonb);
END $$;
REVOKE EXECUTE ON FUNCTION public.admin_dto_waitlist() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.admin_dto_waitlist() TO authenticated, service_role;