-- Account settings, privacy, blocking, notification preferences, payment notices and recurring publication.
-- Additive only: no existing row, table or column is removed or rewritten.

-- 1. Profile settings ------------------------------------------------------
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS first_name text,
  ADD COLUMN IF NOT EXISTS last_name text,
  ADD COLUMN IF NOT EXISTS phone_verified_at timestamptz,
  ADD COLUMN IF NOT EXISTS profile_visibility text NOT NULL DEFAULT 'public',
  ADD COLUMN IF NOT EXISTS show_online_status boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS privacy_preferences jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS notification_preferences jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS billing_details jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS deactivated_at timestamptz;
ALTER TABLE public.profiles ADD CONSTRAINT profiles_profile_visibility_check CHECK (profile_visibility IN ('public','restricted'));
COMMENT ON COLUMN public.profiles.profile_visibility IS 'public or restricted; restricted profiles open only for the member, staff and members they already work with';
COMMENT ON COLUMN public.profiles.billing_details IS 'Billing name, company and tax registration kept by FrustFreeOps; never card or bank details';

-- 2. Private addresses -----------------------------------------------------
CREATE TABLE public.account_addresses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  kind text NOT NULL CHECK (kind IN ('residential','business')),
  label text, recipient text,
  line1 text NOT NULL, line2 text, city text NOT NULL, region text, postal_code text,
  country text NOT NULL CHECK (country ~ '^[A-Z]{2}$'),
  is_primary boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX account_addresses_user_idx ON public.account_addresses (user_id, created_at DESC);
CREATE UNIQUE INDEX account_addresses_one_primary ON public.account_addresses (user_id) WHERE is_primary;
GRANT SELECT ON public.account_addresses TO authenticated;
GRANT ALL ON public.account_addresses TO service_role;
ALTER TABLE public.account_addresses ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Members read their own addresses" ON public.account_addresses FOR SELECT TO authenticated USING (user_id = (SELECT auth.uid()));

-- 3. Blocked accounts ------------------------------------------------------
CREATE TABLE public.blocked_accounts (
  blocker_id uuid NOT NULL,
  blocked_id uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (blocker_id, blocked_id),
  CHECK (blocker_id <> blocked_id)
);
CREATE INDEX blocked_accounts_blocked_idx ON public.blocked_accounts (blocked_id);
GRANT SELECT ON public.blocked_accounts TO authenticated;
GRANT ALL ON public.blocked_accounts TO service_role;
ALTER TABLE public.blocked_accounts ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Members read the accounts they blocked" ON public.blocked_accounts FOR SELECT TO authenticated USING (blocker_id = (SELECT auth.uid()));

-- 4. Sign-in history -------------------------------------------------------
CREATE TABLE public.login_activity (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  session_id uuid NOT NULL,
  signed_in_at timestamptz NOT NULL DEFAULT now(),
  user_agent text,
  country text,
  UNIQUE (user_id, session_id)
);
CREATE INDEX login_activity_user_idx ON public.login_activity (user_id, signed_in_at DESC);
GRANT SELECT ON public.login_activity TO authenticated;
GRANT ALL ON public.login_activity TO service_role;
ALTER TABLE public.login_activity ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Members read their own sign-in history" ON public.login_activity FOR SELECT TO authenticated USING (user_id = (SELECT auth.uid()));

-- 5. One-time codes (backend only) ----------------------------------------
CREATE TABLE public.account_otps (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  purpose text NOT NULL CHECK (purpose IN ('delete_account')),
  code_hash text NOT NULL,
  expires_at timestamptz NOT NULL,
  attempts integer NOT NULL DEFAULT 0,
  verified_at timestamptz,
  consumed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX account_otps_user_idx ON public.account_otps (user_id, purpose, created_at DESC);
REVOKE ALL ON public.account_otps FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.account_otps TO service_role;
ALTER TABLE public.account_otps ENABLE ROW LEVEL SECURITY;

-- 6. Deletion requests -----------------------------------------------------
CREATE TABLE public.account_deletion_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','cancelled','approved','rejected','completed')),
  reason text,
  verified_at timestamptz NOT NULL,
  requested_at timestamptz NOT NULL DEFAULT now(),
  reviewed_by uuid,
  reviewed_at timestamptz,
  review_note text
);
CREATE UNIQUE INDEX account_deletion_requests_one_open ON public.account_deletion_requests (user_id) WHERE status IN ('pending','approved');
CREATE INDEX account_deletion_requests_status_idx ON public.account_deletion_requests (status, requested_at DESC);
GRANT SELECT ON public.account_deletion_requests TO authenticated;
GRANT ALL ON public.account_deletion_requests TO service_role;
ALTER TABLE public.account_deletion_requests ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Members and staff read deletion requests" ON public.account_deletion_requests FOR SELECT TO authenticated USING (user_id = (SELECT auth.uid()) OR (SELECT public.is_admin()));

-- 7. Payment and account notices ------------------------------------------
CREATE TABLE public.account_notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  kind text NOT NULL CHECK (kind IN ('project_published','payment_received','payment_released','payment_failed','refund_completed','refund_failed','withdrawal_requested','withdrawal_completed','withdrawal_failed')),
  title text NOT NULL,
  body text NOT NULL,
  link text NOT NULL DEFAULT '/dashboard',
  ref text NOT NULL,
  in_app boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  read_at timestamptz,
  cleared_at timestamptz,
  UNIQUE (user_id, kind, ref)
);
CREATE INDEX account_notifications_user_idx ON public.account_notifications (user_id, created_at DESC);
GRANT SELECT ON public.account_notifications TO authenticated;
GRANT ALL ON public.account_notifications TO service_role;
ALTER TABLE public.account_notifications ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Members read their own account notices" ON public.account_notifications FOR SELECT TO authenticated USING (user_id = (SELECT auth.uid()) AND in_app);

-- A notice the member switched off in the app is kept but no longer listed.
ALTER TABLE public.worker_notifications ADD COLUMN IF NOT EXISTS in_app boolean NOT NULL DEFAULT true;
ALTER TABLE public.quote_notifications ADD COLUMN IF NOT EXISTS in_app boolean NOT NULL DEFAULT true;
DROP POLICY "Workers read own notifications" ON public.worker_notifications;
CREATE POLICY "Workers read own notifications" ON public.worker_notifications FOR SELECT TO authenticated USING (worker_id = (SELECT auth.uid()) AND in_app);
DROP POLICY "Members read their own quotation notifications" ON public.quote_notifications;
CREATE POLICY "Members read their own quotation notifications" ON public.quote_notifications FOR SELECT TO authenticated USING (user_id = (SELECT auth.uid()) AND in_app);

-- 8. Shared rules ----------------------------------------------------------
CREATE FUNCTION public.is_blocked_between(_a uuid, _b uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT _a IS NOT NULL AND _b IS NOT NULL AND EXISTS (SELECT 1 FROM public.blocked_accounts b WHERE (b.blocker_id = _a AND b.blocked_id = _b) OR (b.blocker_id = _b AND b.blocked_id = _a));
$$;

-- Two members who already share a project, interest, application or quotation thread keep seeing each other.
CREATE FUNCTION public.members_connected(_a uuid, _b uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT _a IS NOT NULL AND _b IS NOT NULL AND (
    EXISTS (SELECT 1 FROM public.tasks t
      CROSS JOIN LATERAL (SELECT CASE WHEN t.client_id = _a THEN _b WHEN t.client_id = _b THEN _a END AS worker) x
      WHERE x.worker IS NOT NULL AND (t.locked_by = x.worker
        OR EXISTS (SELECT 1 FROM public.task_assignments a WHERE a.task_id = t.id AND a.worker_id = x.worker)
        OR EXISTS (SELECT 1 FROM public.task_agreements g WHERE g.task_id = t.id AND g.worker_id = x.worker)
        OR EXISTS (SELECT 1 FROM public.task_negotiations n WHERE n.task_id = t.id AND n.worker_id = x.worker)
        OR EXISTS (SELECT 1 FROM public.fixed_applications f WHERE f.task_id = t.id AND f.worker_id = x.worker)))
    OR EXISTS (SELECT 1 FROM public.quote_requests q JOIN public.quote_messages m ON m.quote_request_id = q.id
      WHERE (q.client_id = _a AND m.worker_id = _b) OR (q.client_id = _b AND m.worker_id = _a)));
$$;

CREATE FUNCTION public.can_view_profile(_target uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT (SELECT auth.uid()) IS NOT NULL AND (
    _target = (SELECT auth.uid())
    OR (SELECT public.is_admin())
    OR public.members_connected((SELECT auth.uid()), _target)
    OR (EXISTS (SELECT 1 FROM public.profiles p WHERE p.user_id = _target AND p.profile_visibility = 'public' AND p.deactivated_at IS NULL)
        AND NOT public.is_blocked_between((SELECT auth.uid()), _target)));
$$;

-- Lists other members can browse leave out restricted, deactivated and blocked accounts.
CREATE FUNCTION public.profile_discoverable(_target uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT EXISTS (SELECT 1 FROM public.profiles p WHERE p.user_id = _target AND p.profile_visibility = 'public' AND p.deactivated_at IS NULL)
    AND NOT public.is_blocked_between((SELECT auth.uid()), _target);
$$;

CREATE FUNCTION public.notification_category_keys() RETURNS text[] LANGUAGE sql IMMUTABLE SET search_path = '' AS $$
  SELECT ARRAY['project_new','project_applications','project_quotations','project_hiring','project_progress','project_milestones','project_completion','project_cancellation','recurring_updates',
    'payment_received','payment_released','refunds','withdrawals_requested','withdrawals_completed','messages_new','messages_replies','support_replies'];
$$;

-- NULL means the notice is essential and cannot be switched off (disputes, failed payments and withdrawals, team messages).
CREATE FUNCTION public.notification_category(_kind text) RETURNS text LANGUAGE sql IMMUTABLE SET search_path = '' AS $$
  SELECT CASE
    WHEN _kind = 'project_published' THEN 'project_new'
    WHEN _kind IN ('worker_interested','premium_match','not_a_fit','reopen_requested','reopen_offer','reopen_declined') THEN 'project_applications'
    WHEN _kind IN ('quote_response','quote_accepted','quote_rejected') THEN 'project_quotations'
    WHEN _kind IN ('premium_selected','direct_selected','worker_assigned','agreement_ready','worker_declined','reopen_agreed','call_booked','budget_proposed','meeting_link') THEN 'project_hiring'
    WHEN _kind IN ('deadline_half','deadline_24h','deadline_2h','phase_due','recording_added','blueprint_ready','revision_requested','revision_responded','revision_decided') THEN 'project_progress'
    WHEN _kind IN ('milestone_submitted','milestone_reviewed','work_submitted') THEN 'project_milestones'
    WHEN _kind IN ('auto_approved','work_rejected') THEN 'project_completion'
    WHEN _kind = 'task_cancelled' THEN 'project_cancellation'
    WHEN _kind = 'payment_received' THEN 'payment_received'
    WHEN _kind = 'payment_released' THEN 'payment_released'
    WHEN _kind = 'refund_completed' THEN 'refunds'
    WHEN _kind = 'withdrawal_requested' THEN 'withdrawals_requested'
    WHEN _kind = 'withdrawal_completed' THEN 'withdrawals_completed'
    WHEN _kind = 'new_message' THEN 'messages_new'
    WHEN _kind = 'quote_reply' THEN 'messages_replies'
    WHEN _kind = 'support_reply' THEN 'support_replies'
    ELSE NULL END;
$$;

CREATE FUNCTION public.notification_allowed(_user uuid, _channel text, _kind text) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT CASE WHEN public.notification_category(_kind) IS NULL THEN true
    ELSE coalesce((SELECT coalesce((p.notification_preferences->'channels'->>_channel)::boolean, true)
                      AND coalesce((p.notification_preferences->'categories'->>public.notification_category(_kind))::boolean, true)
                   FROM public.profiles p WHERE p.user_id = _user), true) END;
$$;

CREATE FUNCTION public.apply_notification_preferences() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE r jsonb := to_jsonb(NEW);
BEGIN
  NEW.in_app := public.notification_allowed(nullif(r->>TG_ARGV[0],'')::uuid, 'in_app', r->>'kind');
  RETURN NEW;
EXCEPTION WHEN OTHERS THEN
  RETURN NEW;
END $$;
CREATE TRIGGER apply_notification_preferences BEFORE INSERT OR UPDATE OF created_at, body ON public.worker_notifications FOR EACH ROW EXECUTE FUNCTION public.apply_notification_preferences('worker_id');
CREATE TRIGGER apply_notification_preferences BEFORE INSERT OR UPDATE OF created_at, body ON public.quote_notifications FOR EACH ROW EXECUTE FUNCTION public.apply_notification_preferences('user_id');
CREATE TRIGGER apply_notification_preferences BEFORE INSERT ON public.account_notifications FOR EACH ROW EXECUTE FUNCTION public.apply_notification_preferences('user_id');

-- 9. Existing functions, now applying privacy, blocks and preferences ------
CREATE OR REPLACE FUNCTION public.open_task_board(_fast boolean DEFAULT false)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$ DECLARE uid uuid:=(select auth.uid()); is_worker boolean; BEGIN IF uid IS NULL THEN RAISE EXCEPTION 'Sign in required'; END IF; is_worker:=public.active_role(uid)='worker'; RETURN coalesce((SELECT jsonb_agg(jsonb_build_object('id',t.id,'title',t.title,'description',t.description,'category',t.category,'tags',t.tags,'price',coalesce(t.approved_price,t.price),'deadline',t.deadline,'created_at',t.created_at,'client_name',coalesce(nullif(btrim(p.name),''),'Client'),'client_avatar_url',p.avatar_url,'client_last_seen_at',CASE WHEN p.show_online_status THEN p.last_seen_at END,'is_funded',t.paid_at IS NOT NULL,'pricing_type',t.pricing_type,'hourly_rate',t.hourly_rate,'max_hours',t.max_hours,'urgent',public.task_is_urgent(t.urgent,t.deadline,t.created_at),'has_plan',EXISTS(SELECT 1 FROM public.project_blueprints b WHERE b.task_id=t.id AND b.status IN ('proposed','agreed')),'recurring',(SELECT jsonb_build_object('frequency',s.frequency,'interval_days',s.interval_days) FROM public.client_task_drafts d JOIN public.recurring_task_schedules s ON s.id=d.schedule_id WHERE d.task_id=t.id LIMIT 1),'awaiting_decision',EXISTS(SELECT 1 FROM public.task_negotiations n WHERE n.task_id=t.id AND n.worker_id=uid AND n.status='active'),'declined',EXISTS(SELECT 1 FROM public.task_negotiations n WHERE n.task_id=t.id AND n.worker_id=uid AND n.status='declined')) ORDER BY t.created_at DESC,t.id) FROM public.tasks t LEFT JOIN public.profiles p ON p.user_id=t.client_id WHERE t.status='open' AND (t.deadline IS NULL OR t.deadline>now()) AND (public.task_post_expires_at(t.pricing_type,t.urgent,t.deadline,t.created_at) IS NULL OR public.task_post_expires_at(t.pricing_type,t.urgent,t.deadline,t.created_at)>now()) AND (NOT is_worker OR t.client_id<>uid) AND NOT EXISTS(SELECT 1 FROM public.hidden_tasks h WHERE h.worker_id=uid AND h.task_id=t.id) AND NOT public.is_blocked_between(uid,t.client_id) AND public.task_is_urgent(t.urgent,t.deadline,t.created_at)=coalesce(_fast,false)),'[]'::jsonb); END $function$;

CREATE OR REPLACE FUNCTION public.worker_public_profile(_worker_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$ DECLARE result jsonb; BEGIN IF (select auth.uid()) IS NULL THEN RAISE EXCEPTION 'Sign in required'; END IF; IF NOT public.can_view_profile(_worker_id) THEN RAISE EXCEPTION 'This profile is not available'; END IF; SELECT jsonb_build_object('user_id',p.user_id,'name',p.name,'avatar_url',p.avatar_url,'rating_avg',public.public_worker_rating(p.user_id),'last_seen_at',CASE WHEN p.show_online_status OR p.user_id=(select auth.uid()) OR public.is_admin() THEN p.last_seen_at END,'verified',public.worker_payout_verified(p.user_id),'joined_at',p.created_at,'bio',p.bio,'portfolio_url',p.portfolio_url,'years_experience',p.years_experience,'work_categories',p.work_categories,'skills',p.skills,'rehire_percent',(SELECT CASE WHEN count(*)>=5 AND count(r.would_rehire)>0 THEN round(100.0*count(*) FILTER(WHERE r.would_rehire)/count(r.would_rehire)) ELSE NULL END FROM public.ratings r WHERE r.ratee_id=p.user_id AND public.rating_is_visible(r.status,r.created_at)), 'history_hidden',NOT (coalesce((p.privacy_preferences->>'show_work_history')::boolean,true) OR p.user_id=(select auth.uid()) OR public.is_admin()),'history',coalesce((SELECT jsonb_agg(h ORDER BY h.started_at DESC) FROM (SELECT t.id,t.title,t.category,coalesce(t.approved_price,t.price) AS price,CASE WHEN t.locked_by=p.user_id THEN t.status::text ELSE 'released' END AS status,min(ta.locked_at) AS started_at,(SELECT r.factor_average FROM public.ratings r WHERE r.task_id=t.id AND r.ratee_id=p.user_id AND public.rating_is_visible(r.status,r.created_at) ORDER BY r.created_at DESC LIMIT 1) AS score,(SELECT r.comment FROM public.ratings r WHERE r.task_id=t.id AND r.ratee_id=p.user_id AND public.rating_is_visible(r.status,r.created_at) ORDER BY r.created_at DESC LIMIT 1) AS comment FROM public.task_assignments ta JOIN public.tasks t ON t.id=ta.task_id WHERE ta.worker_id=p.user_id AND (coalesce((p.privacy_preferences->>'show_work_history')::boolean,true) OR p.user_id=(select auth.uid()) OR public.is_admin()) GROUP BY t.id) h),'[]')) INTO result FROM public.profiles p JOIN public.user_roles ur ON ur.user_id=p.user_id AND ur.role='worker' WHERE p.user_id=_worker_id; IF result IS NULL THEN RAISE EXCEPTION 'Worker not found'; END IF; RETURN result; END $function$;

CREATE OR REPLACE FUNCTION public.browse_rated_workers(_page integer DEFAULT 0, _min_rating numeric DEFAULT 4.2)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE m numeric := greatest(coalesce(_min_rating,0),0);
BEGIN
 IF (select auth.uid()) IS NULL OR public.current_plan()<>'pro' OR NOT EXISTS(SELECT 1 FROM public.user_roles WHERE user_id=(select auth.uid()) AND role='client') THEN RAISE EXCEPTION 'Pro clients only'; END IF;
 RETURN jsonb_build_object('total',(SELECT count(*) FROM public.profiles p JOIN public.user_roles r ON r.user_id=p.user_id WHERE r.role='worker' AND public.worker_payout_verified(p.user_id) AND p.user_id<>(select auth.uid()) AND public.profile_discoverable(p.user_id) AND public.public_worker_rating(p.user_id)>=m),
 'workers',coalesce((SELECT jsonb_agg(w ORDER BY w.rating_avg DESC,w.name,w.user_id) FROM (SELECT p.user_id,p.name,public.public_worker_rating(p.user_id) AS rating_avg,public.worker_payout_verified(p.user_id) AS verified,p.work_categories,p.skills,p.bio,p.years_experience FROM public.profiles p JOIN public.user_roles r ON r.user_id=p.user_id WHERE r.role='worker' AND public.worker_payout_verified(p.user_id) AND p.user_id<>(select auth.uid()) AND public.profile_discoverable(p.user_id) AND public.public_worker_rating(p.user_id)>=m ORDER BY public.public_worker_rating(p.user_id) DESC,p.name,p.user_id LIMIT 25 OFFSET greatest(coalesce(_page,0),0)*25) w),'[]'::jsonb));
END $function$;

CREATE OR REPLACE FUNCTION public.client_public_profile(_client_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE uid uuid := (SELECT auth.uid()); result jsonb;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Sign in required'; END IF;
  IF uid <> _client_id AND NOT public.is_admin() AND NOT EXISTS(
    SELECT 1 FROM public.tasks t WHERE t.client_id=_client_id AND (
      t.locked_by=uid
      OR EXISTS(SELECT 1 FROM public.task_assignments a WHERE a.task_id=t.id AND a.worker_id=uid)
      OR EXISTS(SELECT 1 FROM public.task_agreements g WHERE g.task_id=t.id AND g.worker_id=uid))
  ) THEN RAISE EXCEPTION 'You can view a client''s profile once you are assigned to one of their tasks'; END IF;
  SELECT jsonb_build_object(
    'user_id',p.user_id,'name',p.name,'avatar_url',p.avatar_url,'country',p.country,'joined_at',p.created_at,'last_seen_at',CASE WHEN p.show_online_status OR p.user_id=uid OR public.is_admin() THEN p.last_seen_at END,
    'business_name',p.business_name,'typical_needs',p.typical_needs,'industry',p.industry,'business_description',p.business_description,
    'verified',p.identity_verification_status='verified',
    'tasks_posted',(SELECT count(*) FROM public.tasks t WHERE t.client_id=p.user_id AND t.status::text IN ('open','locked','submitted','approved','disputed','resolved','agreement_pending','scheduling_open','price_finalized')),
    'tasks_completed',(SELECT count(*) FROM public.tasks t WHERE t.client_id=p.user_id AND t.status::text IN ('approved','resolved')),
    'rating_avg',(SELECT round(avg(r.factor_average),2) FROM public.ratings r JOIN public.tasks t ON t.id=r.task_id AND t.client_id=p.user_id WHERE r.ratee_id=p.user_id AND public.rating_is_visible(r.status,r.created_at)),
    'rating_count',(SELECT count(*) FROM public.ratings r JOIN public.tasks t ON t.id=r.task_id AND t.client_id=p.user_id WHERE r.ratee_id=p.user_id AND public.rating_is_visible(r.status,r.created_at))
  ) INTO result FROM public.profiles p WHERE p.user_id=_client_id;
  IF result IS NULL THEN RAISE EXCEPTION 'Client not found'; END IF;
  RETURN result;
END $function$;

CREATE OR REPLACE FUNCTION public.task_client_presence(_task_ids uuid[])
 RETURNS TABLE(task_id uuid, client_name text, last_seen_at timestamp with time zone)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  SELECT t.id, coalesce(nullif(btrim(p.name),''),'Client'), CASE WHEN p.show_online_status THEN p.last_seen_at END
  FROM public.tasks t JOIN public.profiles p ON p.user_id = t.client_id
  WHERE (select auth.uid()) IS NOT NULL AND t.id = ANY(_task_ids)
    AND (t.status::text = 'open' OR t.locked_by = (select auth.uid())
         OR EXISTS(SELECT 1 FROM public.task_assignments a WHERE a.task_id = t.id AND a.worker_id = (select auth.uid())))
$function$;

CREATE OR REPLACE FUNCTION public.push_notify()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE cfg public.push_config; r jsonb := to_jsonb(NEW); o jsonb; who uuid; src text := TG_ARGV[0];
BEGIN
  BEGIN
    IF src = 'direct' THEN
      IF NOT COALESCE((r->>'from_staff')::boolean, false) THEN RETURN NULL; END IF;
      who := (r->>'member_id')::uuid;
    ELSE
      who := (r->>(CASE WHEN src = 'task' THEN 'worker_id' ELSE 'user_id' END))::uuid;
      IF r->>'read_at' IS NOT NULL THEN RETURN NULL; END IF;
      IF TG_OP = 'UPDATE' THEN
        o := to_jsonb(OLD);
        -- Only an alert that fires again (new time or new text), not a read or clear.
        IF (r->>'created_at') IS NOT DISTINCT FROM (o->>'created_at') AND (r->>'body') IS NOT DISTINCT FROM (o->>'body') THEN RETURN NULL; END IF;
      END IF;
    END IF;
    IF who IS NOT NULL AND NOT public.notification_allowed(who, 'push', CASE WHEN src = 'direct' THEN 'team_message' ELSE r->>'kind' END) THEN RETURN NULL; END IF;
    IF who IS NULL OR NOT EXISTS (SELECT 1 FROM public.push_subscriptions s WHERE s.user_id = who) THEN RETURN NULL; END IF;
    SELECT * INTO cfg FROM public.push_config LIMIT 1;
    IF NOT FOUND THEN RETURN NULL; END IF;
    PERFORM net.http_post(
      url := cfg.function_url,
      body := jsonb_build_object('source', src, 'id', r->>'id'),
      headers := jsonb_build_object('Content-Type', 'application/json', 'x-push-token', cfg.dispatch_token),
      timeout_milliseconds := 8000);
  EXCEPTION WHEN OTHERS THEN NULL;
  END;
  RETURN NULL;
END $function$;

CREATE OR REPLACE FUNCTION public.email_copy_recipient_base(_src text, _op text, _new jsonb, _old jsonb)
 RETURNS uuid
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
DECLARE who uuid;
BEGIN
  IF _src = 'direct' THEN
    IF _op <> 'INSERT' OR NOT COALESCE((_new->>'from_staff')::boolean, false) THEN RETURN NULL; END IF;
    RETURN (_new->>'member_id')::uuid;
  ELSIF _src = 'support' THEN
    IF _op <> 'INSERT' THEN RETURN NULL; END IF;
    SELECT t.user_id INTO who FROM public.support_tickets t WHERE t.id = (_new->>'ticket_id')::uuid;
    IF who IS NULL OR who = (_new->>'author_id')::uuid THEN RETURN NULL; END IF;
    RETURN who;
  ELSIF _src IN ('task', 'quote', 'account') THEN
    IF _new->>'read_at' IS NOT NULL THEN RETURN NULL; END IF;
    IF _op = 'UPDATE' THEN
      -- Only an alert that fires again (new time or new text), not a read or clear.
      IF (_new->>'created_at') IS NOT DISTINCT FROM (_old->>'created_at') AND (_new->>'body') IS NOT DISTINCT FROM (_old->>'body') THEN RETURN NULL; END IF;
      -- Only a repeat of the same chat alert is merged into the email already sent; any other change is always emailed.
      IF _old->>'read_at' IS NULL
        AND (_old->>'kind') IS NOT DISTINCT FROM (_new->>'kind')
        AND COALESCE(_new->>'kind', '') ~* '(message|reply)'
        AND (_old->>'created_at')::timestamptz > now() - public.email_refire_window() THEN RETURN NULL; END IF;
    END IF;
    RETURN (_new->>(CASE WHEN _src = 'task' THEN 'worker_id' ELSE 'user_id' END))::uuid;
  END IF;
  RETURN NULL;
END $function$;

CREATE OR REPLACE FUNCTION public.block_revoked_account()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE who uuid := nullif(to_jsonb(NEW)->>TG_ARGV[0],'')::uuid;
BEGIN
  IF EXISTS(SELECT 1 FROM public.profiles p WHERE p.access_revoked AND (p.user_id=who OR p.user_id=(SELECT auth.uid()))) THEN
    RAISE EXCEPTION 'This account''s access has been revoked. Contact support.';
  END IF;
  IF EXISTS(SELECT 1 FROM public.profiles p WHERE p.user_id=(SELECT auth.uid()) AND p.deactivated_at IS NOT NULL) THEN
    RAISE EXCEPTION 'This account is deactivated. Reactivate it to continue.';
  END IF;
  RETURN NEW;
END $function$;

CREATE OR REPLACE FUNCTION public.track_funnel_event(_name text, _visitor uuid, _role text DEFAULT NULL::text, _source text DEFAULT NULL::text, _campaign text DEFAULT NULL::text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
BEGIN
  -- A signed-in member who switched journey statistics off is never counted.
  IF (SELECT auth.uid()) IS NOT NULL AND NOT coalesce((SELECT (p.privacy_preferences->>'usage_analytics')::boolean FROM public.profiles p WHERE p.user_id=(SELECT auth.uid())),true) THEN RETURN; END IF;
  IF _visitor IS NULL OR _name IS NULL OR _name NOT IN ('homepage_view','globe_loaded','globe_interaction','country_selected','task_preview_opened','sample_journey_started',
    'sample_journey_completed','post_task_cta_clicked','find_work_cta_clicked','interest_cta_clicked','registration_started') THEN RETURN; END IF;
  -- One row per visitor and event, so a repeat never counts twice.
  INSERT INTO public.funnel_events(name, visitor, role, source, campaign)
  VALUES (_name, _visitor, CASE WHEN _role IN ('client','worker') THEN _role END,
    CASE WHEN lower(_source) ~ '^[a-z0-9_.-]{1,40}$' THEN lower(_source) END, CASE WHEN lower(_campaign) ~ '^[a-z0-9_.-]{1,40}$' THEN lower(_campaign) END)
  ON CONFLICT (visitor, name) DO NOTHING;
END $function$;

CREATE OR REPLACE FUNCTION public.generate_recurring_drafts_internal()
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE r public.recurring_task_schedules; i integer; n timestamptz; c integer:=0; BEGIN
FOR r IN SELECT s.* FROM public.recurring_task_schedules s JOIN public.profiles p ON p.user_id=s.client_id WHERE s.status='active' AND s.next_run_at<=now() AND p.plan='pro' AND NOT p.access_revoked AND p.deactivated_at IS NULL ORDER BY s.next_run_at LIMIT 100 FOR UPDATE OF s SKIP LOCKED LOOP
INSERT INTO public.client_task_drafts(client_id,schedule_id,occurrence_index,scheduled_at,configuration,deadline_at) VALUES(r.client_id,r.id,r.next_index,r.next_run_at,r.configuration||jsonb_build_object('deadline',''),public.recurring_occurrence(r.start_local,r.frequency,r.interval_days,r.next_index+1,r.timezone)) ON CONFLICT(schedule_id,occurrence_index) DO NOTHING;
IF FOUND THEN c:=c+1; END IF;
i:=r.next_index+1; n:=public.recurring_occurrence(r.start_local,r.frequency,r.interval_days,i,r.timezone);
UPDATE public.recurring_task_schedules SET next_index=i,next_run_at=n,status=CASE WHEN (r.max_occurrences IS NOT NULL AND i>=r.max_occurrences) OR (r.end_local IS NOT NULL AND n>(r.end_local AT TIME ZONE r.timezone)) THEN 'finished' ELSE 'active' END WHERE id=r.id;
END LOOP; RETURN c; END $function$;

CREATE OR REPLACE FUNCTION public.save_recurring_schedule(_id uuid, _name text, _configuration jsonb, _frequency text, _interval_days integer, _timezone text, _start_local timestamp without time zone, _end_local timestamp without time zone, _max_occurrences integer)
 RETURNS recurring_task_schedules
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE u uuid := public.require_client_tools(); r public.recurring_task_schedules; c jsonb := public.clean_task_configuration(_configuration) || jsonb_build_object('deadline',''); i integer:=0; n timestamptz; BEGIN
IF length(btrim(coalesce(_name,''))) NOT BETWEEN 1 AND 140 THEN RAISE EXCEPTION 'Enter a schedule name'; END IF;
IF _frequency IS NULL OR _frequency NOT IN ('daily','weekly','monthly','custom') OR _interval_days IS NULL OR _interval_days NOT BETWEEN 1 AND 365 THEN RAISE EXCEPTION 'Invalid frequency'; END IF;
IF _timezone IS NULL OR NOT EXISTS(SELECT 1 FROM pg_timezone_names WHERE name=_timezone) THEN RAISE EXCEPTION 'Choose a valid timezone'; END IF;
IF _start_local IS NULL OR (_end_local IS NOT NULL AND _end_local<_start_local) OR (_max_occurrences IS NOT NULL AND _max_occurrences NOT BETWEEN 1 AND 10000) THEN RAISE EXCEPTION 'Choose a start date, and a recurrence end date that is not before it'; END IF;
IF _id IS NOT NULL THEN SELECT * INTO r FROM public.recurring_task_schedules WHERE id=_id AND client_id=u FOR UPDATE; IF NOT FOUND OR r.status IN ('cancelled','finished') THEN RAISE EXCEPTION 'Editable schedule not found'; END IF; i:=r.next_index; END IF;
n:=public.recurring_occurrence(_start_local,_frequency,_interval_days,i,_timezone);
WHILE n<now() AND i<10000 LOOP i:=i+1; n:=public.recurring_occurrence(_start_local,_frequency,_interval_days,i,_timezone); END LOOP;
IF (_max_occurrences IS NOT NULL AND i>=_max_occurrences) OR (_end_local IS NOT NULL AND n>(_end_local AT TIME ZONE _timezone)) THEN RAISE EXCEPTION 'Schedule has no future occurrences'; END IF;
IF _id IS NULL THEN INSERT INTO public.recurring_task_schedules(client_id,name,configuration,frequency,interval_days,timezone,start_local,end_local,max_occurrences,next_index,next_run_at) VALUES(u,btrim(_name),c,_frequency,_interval_days,_timezone,_start_local,_end_local,_max_occurrences,i,n) RETURNING * INTO r;
ELSE UPDATE public.recurring_task_schedules SET name=btrim(_name),configuration=c,frequency=_frequency,interval_days=_interval_days,timezone=_timezone,start_local=_start_local,end_local=_end_local,max_occurrences=_max_occurrences,next_index=i,next_run_at=n,updated_at=now() WHERE id=_id RETURNING * INTO r; END IF; RETURN r; END $function$;

-- Email copies follow the member's email and category switches.
CREATE OR REPLACE FUNCTION public.email_copy_recipient(_src text, _op text, _new jsonb, _old jsonb) RETURNS uuid LANGUAGE plpgsql STABLE SET search_path = '' AS $$
DECLARE who uuid := public.email_copy_recipient_base(_src, _op, _new, _old);
BEGIN
  IF who IS NULL THEN RETURN NULL; END IF;
  IF NOT public.notification_allowed(who, 'email', CASE _src WHEN 'support' THEN 'support_reply' WHEN 'direct' THEN 'team_message' ELSE _new->>'kind' END) THEN RETURN NULL; END IF;
  RETURN who;
END $$;

CREATE TRIGGER push_account_notifications AFTER INSERT ON public.account_notifications FOR EACH ROW EXECUTE FUNCTION public.push_notify('account');
CREATE TRIGGER email_account_notifications AFTER INSERT ON public.account_notifications FOR EACH ROW EXECUTE FUNCTION public.email_notify('account');
CREATE TRIGGER ring_account_notifications AFTER INSERT ON public.account_notifications FOR EACH ROW EXECUTE FUNCTION public.ring_users('user_id');

-- 10. Blocking stops new contact, never an existing project -----------------
CREATE FUNCTION public.enforce_member_blocks() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE r jsonb := to_jsonb(NEW); worker uuid := nullif(r->>'worker_id','')::uuid; client uuid;
BEGIN
  IF TG_TABLE_NAME = 'quote_messages' THEN
    -- A quotation the client already accepted stays open to both sides.
    SELECT q.client_id INTO client FROM public.quote_requests q WHERE q.id = (r->>'quote_request_id')::uuid AND q.accepted_worker_id IS DISTINCT FROM worker;
  ELSE
    SELECT t.client_id INTO client FROM public.tasks t WHERE t.id = (r->>'task_id')::uuid;
  END IF;
  IF public.is_blocked_between(worker, client) THEN RAISE EXCEPTION 'You cannot contact this member.'; END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER enforce_member_blocks BEFORE INSERT ON public.task_negotiations FOR EACH ROW EXECUTE FUNCTION public.enforce_member_blocks();
CREATE TRIGGER enforce_member_blocks BEFORE INSERT ON public.fixed_applications FOR EACH ROW EXECUTE FUNCTION public.enforce_member_blocks();
CREATE TRIGGER enforce_member_blocks BEFORE INSERT ON public.quote_messages FOR EACH ROW EXECUTE FUNCTION public.enforce_member_blocks();

-- 11. Payment, refund and withdrawal notices --------------------------------
CREATE FUNCTION public.notify_account(_user uuid, _kind text, _title text, _body text, _link text, _ref text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF _user IS NULL OR _ref IS NULL THEN RETURN; END IF;
  INSERT INTO public.account_notifications (user_id, kind, title, body, link, ref)
  VALUES (_user, _kind, left(_title, 200), left(_body, 500), _link, _ref)
  ON CONFLICT (user_id, kind, ref) DO NOTHING;
EXCEPTION WHEN OTHERS THEN NULL;
END $$;

-- Records a notice after a money record changes. It never changes the money record and never fails it.
CREATE FUNCTION public.account_money_notices() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE r jsonb := to_jsonb(NEW); o jsonb; amt text;
BEGIN
  BEGIN
    IF TG_OP = 'UPDATE' THEN o := to_jsonb(OLD); END IF;
    IF TG_TABLE_NAME = 'payout_requests' THEN
      amt := '$' || to_char((r->>'amount')::numeric, 'FM999,999,990.00');
      IF TG_OP = 'INSERT' THEN
        PERFORM public.notify_account((r->>'worker_id')::uuid, 'withdrawal_requested', 'Withdrawal requested', format('Your withdrawal of %s has been requested and is being processed.', amt), '/wallet', r->>'id');
      ELSIF (r->>'status') IS DISTINCT FROM (o->>'status') THEN
        IF r->>'status' = 'completed' THEN
          PERFORM public.notify_account((r->>'worker_id')::uuid, 'withdrawal_completed', 'Withdrawal completed', format('Your withdrawal of %s is marked as completed.', amt), '/wallet', r->>'id');
        ELSIF r->>'status' IN ('failed','recovered') THEN
          PERFORM public.notify_account((r->>'worker_id')::uuid, 'withdrawal_failed', 'Withdrawal could not be completed', format('Your withdrawal of %s did not go through. Open Wallet to see the reason and what happens next.', amt), '/wallet', (r->>'id') || ':' || (r->>'status'));
        END IF;
      END IF;
    ELSIF TG_TABLE_NAME = 'earnings_ledger' THEN
      IF (r->>'amount')::numeric > 0 THEN
        PERFORM public.notify_account((r->>'worker_id')::uuid, 'payment_released', 'Payment released', format('$%s has been added to your wallet.', to_char((r->>'amount')::numeric, 'FM999,999,990.00')), '/wallet', r->>'id');
      END IF;
    ELSIF TG_TABLE_NAME = 'task_refunds' THEN
      IF (r->>'status') IS DISTINCT FROM (o->>'status') AND r->>'status' IN ('completed','failed') THEN
        amt := '$' || to_char((r->>'amount')::numeric, 'FM999,999,990.00');
        IF r->>'status' = 'completed' THEN
          PERFORM public.notify_account((r->>'client_id')::uuid, 'refund_completed', 'Refund confirmed', format('Your refund of %s has been confirmed by the payment provider.', amt), '/dashboard?task=' || (r->>'task_id'), r->>'id');
        ELSE
          PERFORM public.notify_account((r->>'client_id')::uuid, 'refund_failed', 'Refund could not be completed', format('Your refund of %s did not go through. Our team has been alerted; contact support if you need help.', amt), '/dashboard?task=' || (r->>'task_id'), r->>'id');
        END IF;
      END IF;
    ELSIF TG_TABLE_NAME = 'tasks' THEN
      IF r->>'paid_at' IS NOT NULL AND (TG_OP = 'INSERT' OR o->>'paid_at' IS NULL) THEN
        PERFORM public.notify_account((r->>'client_id')::uuid, 'payment_received', 'Payment received', format('Your payment for "%s" has been confirmed.', left(r->>'title', 120)), '/dashboard?task=' || (r->>'id'), r->>'id');
      END IF;
      IF TG_OP = 'INSERT' AND r->>'status' = 'open' THEN
        PERFORM public.notify_account((r->>'client_id')::uuid, 'project_published', 'Your project is live', format('"%s" is now open to workers.', left(r->>'title', 120)), '/dashboard?task=' || (r->>'id'), r->>'id');
      END IF;
      IF TG_OP = 'UPDATE' AND r->>'hourly_charge_status' = 'failed' AND (o->>'hourly_charge_status') IS DISTINCT FROM 'failed' THEN
        PERFORM public.notify_account((r->>'client_id')::uuid, 'payment_failed', 'Payment could not be taken', format('The payment for "%s" did not go through. Open the project to pay.', left(r->>'title', 120)), '/dashboard?task=' || (r->>'id'), (r->>'id') || ':' || coalesce(r->>'hourly_charge_attempts', '0'));
      END IF;
    END IF;
  EXCEPTION WHEN OTHERS THEN NULL;
  END;
  RETURN NULL;
END $$;
CREATE TRIGGER zz_account_money_notices AFTER INSERT OR UPDATE OF status ON public.payout_requests FOR EACH ROW EXECUTE FUNCTION public.account_money_notices();
CREATE TRIGGER zz_account_money_notices AFTER INSERT ON public.earnings_ledger FOR EACH ROW EXECUTE FUNCTION public.account_money_notices();
CREATE TRIGGER zz_account_money_notices AFTER INSERT OR UPDATE OF status ON public.task_refunds FOR EACH ROW EXECUTE FUNCTION public.account_money_notices();
CREATE TRIGGER zz_account_money_notices AFTER INSERT OR UPDATE OF paid_at, hourly_charge_status ON public.tasks FOR EACH ROW EXECUTE FUNCTION public.account_money_notices();

CREATE FUNCTION public.mark_account_notifications(_id uuid DEFAULT NULL, _clear boolean DEFAULT false) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF (SELECT auth.uid()) IS NULL THEN RAISE EXCEPTION 'Sign in required'; END IF;
  UPDATE public.account_notifications SET read_at = coalesce(read_at, now()), cleared_at = CASE WHEN _clear THEN coalesce(cleared_at, now()) ELSE cleared_at END
   WHERE user_id = (SELECT auth.uid()) AND (_id IS NULL OR id = _id);
END $$;

-- 12. What still has to be settled before an account can pause or close ------
CREATE FUNCTION public.account_obligations(_uid uuid) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE o jsonb := '[]'::jsonb; n integer; p public.profiles;
BEGIN
  SELECT * INTO p FROM public.profiles WHERE user_id = _uid;
  SELECT count(*) INTO n FROM public.tasks t WHERE t.client_id = _uid AND t.status::text IN ('open','locked','submitted','pending_price_review','needs_client_revision','payment_due','scheduling_open','agreement_pending','price_finalized');
  IF n > 0 THEN o := o || jsonb_build_object('code','client_projects','blocks_deactivation',true,'message',format('You have %s active or pending project(s) as a client.', n),'action','Complete or cancel them in My Tasks.','link','/dashboard'); END IF;
  SELECT count(*) INTO n FROM public.tasks t WHERE t.locked_by = _uid AND t.status::text IN ('locked','submitted','agreement_pending');
  IF n > 0 THEN o := o || jsonb_build_object('code','worker_projects','blocks_deactivation',true,'message',format('You have %s project(s) in progress as a worker.', n),'action','Deliver the work and wait for the client''s approval in My Tasks.','link','/dashboard'); END IF;
  SELECT count(*) INTO n FROM public.tasks t WHERE (t.client_id = _uid OR t.locked_by = _uid) AND t.status::text = 'disputed';
  IF n > 0 THEN o := o || jsonb_build_object('code','disputes','blocks_deactivation',true,'message',format('You have %s open dispute(s).', n),'action','Wait for the team''s decision; you can add evidence from the project.','link','/dashboard'); END IF;
  SELECT count(*) INTO n FROM public.task_agreements a WHERE (a.client_id = _uid OR a.worker_id = _uid) AND a.status = 'pending';
  IF n > 0 THEN o := o || jsonb_build_object('code','agreements','blocks_deactivation',true,'message',format('You have %s project agreement(s) waiting for a decision.', n),'action','Agree to or decline them in My Tasks.','link','/dashboard'); END IF;
  SELECT count(*) INTO n FROM public.payout_requests r WHERE r.worker_id = _uid AND r.status IN ('pending','processing','reversal_pending','manual_review');
  IF n > 0 THEN o := o || jsonb_build_object('code','withdrawals','blocks_deactivation',true,'message',format('You have %s withdrawal(s) still being processed.', n),'action','Wait until they show as completed in Wallet.','link','/wallet'); END IF;
  SELECT count(*) INTO n FROM public.tasks t WHERE t.client_id = _uid AND t.pricing_type = 'hourly' AND t.hours_approved_at IS NOT NULL AND t.hourly_charge_status IN ('pending','processing','failed');
  IF n > 0 THEN o := o || jsonb_build_object('code','outstanding_payments','blocks_deactivation',true,'message',format('You have %s approved hourly project(s) not yet paid.', n),'action','Complete the payment from the project in My Tasks.','link','/dashboard'); END IF;
  SELECT count(*) INTO n FROM public.task_refunds f WHERE f.client_id = _uid AND f.status IN ('pending','processing');
  IF n > 0 THEN o := o || jsonb_build_object('code','refunds','blocks_deactivation',false,'message',format('You have %s refund(s) still being processed.', n),'action','Wait until the refund is confirmed.','link','/dashboard'); END IF;
  IF coalesce(p.wallet_balance, 0) > 0 THEN o := o || jsonb_build_object('code','wallet_balance','blocks_deactivation',false,'message',format('Your wallet still holds $%s.', to_char(p.wallet_balance, 'FM999,999,990.00')),'action','Withdraw it in Wallet first.','link','/wallet'); END IF;
  IF p.plan = 'pro' AND p.whop_membership_id IS NOT NULL THEN o := o || jsonb_build_object('code','subscription','blocks_deactivation',false,'message','Your Client Pro subscription is still active.','action','Cancel it in Payment & Billing and wait for the paid period to end.','link','/settings?section=billing'); END IF;
  RETURN o;
END $$;

-- 13. Settings read model ----------------------------------------------------
CREATE FUNCTION public.account_settings_view(_uid uuid) RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT jsonb_build_object(
    'personal', jsonb_build_object(
      'first_name', coalesce(p.first_name, nullif(split_part(btrim(coalesce(p.name,'')), ' ', 1), '')),
      'last_name', coalesce(p.last_name, nullif(btrim(substr(btrim(coalesce(p.name,'')), length(split_part(btrim(coalesce(p.name,'')), ' ', 1)) + 1)), '')),
      'name', p.name, 'email', u.email, 'pending_email', nullif(u.email_change, ''),
      'phone', CASE WHEN u.phone_confirmed_at IS NOT NULL AND coalesce(u.phone,'') <> '' THEN '+' || u.phone END,
      'phone_verified_at', u.phone_confirmed_at, 'pending_phone', nullif(u.phone_change, ''),
      'country', p.country, 'state', p.state),
    'security', jsonb_build_object(
      'has_password', coalesce(u.encrypted_password,'') <> '',
      'providers', coalesce(u.raw_app_meta_data->'providers', '[]'::jsonb),
      'login_activity', coalesce((SELECT jsonb_agg(jsonb_build_object('id', l.id, 'signed_in_at', l.signed_in_at, 'user_agent', l.user_agent, 'country', l.country,
          'is_current', l.session_id = nullif((SELECT auth.jwt())->>'session_id','')::uuid) ORDER BY l.signed_in_at DESC)
        FROM (SELECT * FROM public.login_activity WHERE user_id = _uid ORDER BY signed_in_at DESC LIMIT 30) l), '[]'::jsonb)),
    'addresses', coalesce((SELECT jsonb_agg(to_jsonb(a) - 'user_id' ORDER BY a.is_primary DESC, a.created_at) FROM public.account_addresses a WHERE a.user_id = _uid), '[]'::jsonb),
    'privacy', jsonb_build_object(
      'profile_visibility', p.profile_visibility, 'show_online_status', p.show_online_status,
      'show_work_history', coalesce((p.privacy_preferences->>'show_work_history')::boolean, true),
      'usage_analytics', coalesce((p.privacy_preferences->>'usage_analytics')::boolean, true),
      'blocked', coalesce((SELECT jsonb_agg(jsonb_build_object('user_id', b.blocked_id, 'name', coalesce(nullif(btrim(bp.name),''),'Member'), 'avatar_url', bp.avatar_url, 'blocked_at', b.created_at) ORDER BY b.created_at DESC)
        FROM public.blocked_accounts b LEFT JOIN public.profiles bp ON bp.user_id = b.blocked_id WHERE b.blocker_id = _uid), '[]'::jsonb)),
    'notifications', jsonb_build_object(
      'channels', jsonb_build_object(
        'email', coalesce((p.notification_preferences->'channels'->>'email')::boolean, true),
        'in_app', coalesce((p.notification_preferences->'channels'->>'in_app')::boolean, true),
        'push', coalesce((p.notification_preferences->'channels'->>'push')::boolean, true)),
      'categories', (SELECT jsonb_object_agg(c, coalesce((p.notification_preferences->'categories'->>c)::boolean, true)) FROM unnest(public.notification_category_keys()) c)),
    'billing', jsonb_build_object(
      'billing_name', coalesce(p.billing_details->>'billing_name',''), 'company_name', coalesce(p.billing_details->>'company_name',''),
      'tax_id_type', coalesce(p.billing_details->>'tax_id_type',''), 'tax_id', coalesce(p.billing_details->>'tax_id',''),
      'billing_address_id', p.billing_details->>'billing_address_id',
      'payment_method_on_file', p.payment_method_on_file, 'plan', p.plan),
    'account', jsonb_build_object(
      'deactivated_at', p.deactivated_at, 'active_role', p.active_role,
      'roles', coalesce((SELECT jsonb_agg(r.role ORDER BY r.created_at) FROM public.user_roles r WHERE r.user_id = _uid), '[]'::jsonb),
      'deletion_request', (SELECT jsonb_build_object('id', d.id, 'status', d.status, 'reason', d.reason, 'requested_at', d.requested_at, 'reviewed_at', d.reviewed_at, 'review_note', d.review_note)
        FROM public.account_deletion_requests d WHERE d.user_id = _uid ORDER BY d.requested_at DESC LIMIT 1),
      'obligations', public.account_obligations(_uid)))
  FROM public.profiles p JOIN auth.users u ON u.id = p.user_id WHERE p.user_id = _uid;
$$;

-- 14. Personal data export ---------------------------------------------------
CREATE FUNCTION public.account_export(_uid uuid) RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT jsonb_build_object(
    'generated_at', now(),
    'notice', 'Passwords, sign-in tokens, security keys, card and bank details and other members'' private information are never included.',
    'account', (SELECT jsonb_build_object('user_id', p.user_id, 'email', u.email, 'phone', p.phone, 'name', p.name, 'first_name', p.first_name, 'last_name', p.last_name,
        'country', p.country, 'state', p.state, 'city', p.city, 'joined_at', p.created_at, 'plan', p.plan, 'active_role', p.active_role,
        'agreed_to_terms', p.agreed_to_terms, 'agreed_at', p.agreed_at, 'terms_accepted_at', p.terms_accepted_at, 'last_sign_in_at', u.last_sign_in_at,
        'wallet_balance', p.wallet_balance, 'payout_preference', p.payout_preference, 'payout_verification_status', p.whop_verification_status,
        'identity_verification_status', p.identity_verification_status, 'deactivated_at', p.deactivated_at)
      FROM public.profiles p JOIN auth.users u ON u.id = p.user_id WHERE p.user_id = _uid),
    'roles', (SELECT coalesce(jsonb_agg(r.role), '[]'::jsonb) FROM public.user_roles r WHERE r.user_id = _uid),
    'profile', (SELECT jsonb_build_object('bio', p.bio, 'skills', p.skills, 'work_categories', p.work_categories, 'years_experience', p.years_experience, 'portfolio_url', p.portfolio_url,
        'business_name', p.business_name, 'industry', p.industry, 'business_description', p.business_description, 'typical_needs', p.typical_needs)
      FROM public.profiles p WHERE p.user_id = _uid),
    'preferences', (SELECT jsonb_build_object('profile_visibility', p.profile_visibility, 'show_online_status', p.show_online_status, 'privacy', p.privacy_preferences,
        'notifications', p.notification_preferences, 'billing_details', p.billing_details) FROM public.profiles p WHERE p.user_id = _uid),
    'addresses', (SELECT coalesce(jsonb_agg(to_jsonb(a) - 'user_id' ORDER BY a.created_at), '[]'::jsonb) FROM public.account_addresses a WHERE a.user_id = _uid),
    'blocked_accounts', (SELECT coalesce(jsonb_agg(jsonb_build_object('name', coalesce(nullif(btrim(bp.name),''),'Member'), 'blocked_at', b.created_at) ORDER BY b.created_at), '[]'::jsonb)
      FROM public.blocked_accounts b LEFT JOIN public.profiles bp ON bp.user_id = b.blocked_id WHERE b.blocker_id = _uid),
    'founding_membership', (SELECT jsonb_build_object('membership_code', f.membership_code, 'role', f.role, 'status', f.status, 'awarded_at', f.awarded_at) FROM public.founding_members f WHERE f.user_id = _uid LIMIT 1),
    'projects_as_client', (SELECT coalesce(jsonb_agg(jsonb_build_object('id', t.id, 'title', t.title, 'description', t.description, 'category', t.category, 'pricing_type', t.pricing_type, 'price', t.price,
        'platform_fee', t.platform_fee, 'status', t.status, 'deadline', t.deadline, 'created_at', t.created_at, 'paid_at', t.paid_at, 'refund_amount', t.refund_amount) ORDER BY t.created_at), '[]'::jsonb)
      FROM public.tasks t WHERE t.client_id = _uid),
    'projects_as_worker', (SELECT coalesce(jsonb_agg(jsonb_build_object('id', t.id, 'title', t.title, 'category', t.category, 'price', t.price, 'status', CASE WHEN t.locked_by = _uid THEN t.status::text ELSE 'released' END, 'created_at', t.created_at) ORDER BY t.created_at), '[]'::jsonb)
      FROM public.tasks t WHERE EXISTS (SELECT 1 FROM public.task_assignments a WHERE a.task_id = t.id AND a.worker_id = _uid)),
    'applications', (SELECT coalesce(jsonb_agg(x ORDER BY x.at), '[]'::jsonb) FROM (
        SELECT 'interest' AS type, n.task_id, n.status, n.started_at AS at, n.decided_at FROM public.task_negotiations n WHERE n.worker_id = _uid
        UNION ALL SELECT 'application', f.task_id, f.status, f.applied_at, f.selected_at FROM public.fixed_applications f WHERE f.worker_id = _uid) x),
    'quotation_requests', (SELECT coalesce(jsonb_agg(jsonb_build_object('id', q.id, 'title', q.title, 'category', q.category, 'brief', q.brief, 'status', q.status, 'created_at', q.created_at) ORDER BY q.created_at), '[]'::jsonb)
      FROM public.quote_requests q WHERE q.client_id = _uid),
    'quotations_sent', (SELECT coalesce(jsonb_agg(jsonb_build_object('quote_request_id', o.quote_request_id, 'amount', o.amount, 'details', o.details, 'status', o.status, 'created_at', o.created_at) ORDER BY o.created_at), '[]'::jsonb)
      FROM public.quote_offers o WHERE o.worker_id = _uid),
    'earnings', (SELECT coalesce(jsonb_agg(jsonb_build_object('task_id', e.task_id, 'amount', e.amount, 'type', e.type, 'gross_amount', e.gross_amount, 'commission_amount', e.commission_amount, 'created_at', e.created_at) ORDER BY e.created_at), '[]'::jsonb)
      FROM public.earnings_ledger e WHERE e.worker_id = _uid),
    'withdrawals', (SELECT coalesce(jsonb_agg(jsonb_build_object('id', r.id, 'amount', r.amount, 'currency', r.currency, 'status', r.status, 'requested_at', r.requested_at, 'completed_at', r.completed_at, 'failure_reason', r.failure_reason) ORDER BY r.requested_at), '[]'::jsonb)
      FROM public.payout_requests r WHERE r.worker_id = _uid),
    'refunds', (SELECT coalesce(jsonb_agg(jsonb_build_object('task_id', f.task_id, 'amount', f.amount, 'currency', f.currency, 'status', f.status, 'created_at', f.created_at, 'completed_at', f.completed_at) ORDER BY f.created_at), '[]'::jsonb)
      FROM public.task_refunds f WHERE f.client_id = _uid),
    'ratings_received', (SELECT coalesce(jsonb_agg(jsonb_build_object('task_id', g.task_id, 'average', g.factor_average, 'comment', g.comment, 'created_at', g.created_at) ORDER BY g.created_at), '[]'::jsonb)
      FROM public.ratings g WHERE g.ratee_id = _uid AND public.rating_is_visible(g.status, g.created_at)),
    'ratings_given', (SELECT coalesce(jsonb_agg(jsonb_build_object('task_id', g.task_id, 'average', g.factor_average, 'comment', g.comment, 'created_at', g.created_at) ORDER BY g.created_at), '[]'::jsonb)
      FROM public.ratings g WHERE g.rater_id = _uid),
    'support_tickets', (SELECT coalesce(jsonb_agg(jsonb_build_object('ticket_code', s.ticket_code, 'subject', s.subject, 'category', s.category, 'description', s.description, 'status', s.status, 'created_at', s.created_at) ORDER BY s.created_at), '[]'::jsonb)
      FROM public.support_tickets s WHERE s.user_id = _uid),
    'sign_in_history', (SELECT coalesce(jsonb_agg(jsonb_build_object('signed_in_at', l.signed_in_at, 'device', l.user_agent, 'country', l.country) ORDER BY l.signed_in_at), '[]'::jsonb)
      FROM public.login_activity l WHERE l.user_id = _uid),
    'deletion_requests', (SELECT coalesce(jsonb_agg(jsonb_build_object('status', d.status, 'reason', d.reason, 'requested_at', d.requested_at) ORDER BY d.requested_at), '[]'::jsonb)
      FROM public.account_deletion_requests d WHERE d.user_id = _uid));
$$;

-- 15. The one settings entry point -------------------------------------------
CREATE FUNCTION public.account_settings(action text, payload jsonb DEFAULT '{}'::jsonb) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  uid uuid := (SELECT auth.uid());
  sid uuid := nullif((SELECT auth.jwt())->>'session_id','')::uuid;
  p public.profiles;
  a public.account_addresses;
  otp public.account_otps;
  v text; v2 text; n integer; target uuid; k text;
  headers jsonb; cats jsonb := '{}'::jsonb; obligations jsonb; blocking jsonb;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Sign in required'; END IF;
  IF payload IS NULL OR jsonb_typeof(payload) <> 'object' THEN payload := '{}'::jsonb; END IF;
  SELECT * INTO p FROM public.profiles WHERE user_id = uid FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Account setup is incomplete'; END IF;
  IF p.access_revoked THEN RAISE EXCEPTION 'This account''s access has been revoked. Contact support.'; END IF;

  IF action = 'get' THEN
    RETURN public.account_settings_view(uid);

  ELSIF action = 'save_name' THEN
    v := btrim(coalesce(payload->>'first_name','')); v2 := btrim(coalesce(payload->>'last_name',''));
    IF length(v) NOT BETWEEN 1 AND 60 OR length(v2) NOT BETWEEN 1 AND 60 OR v !~ '[[:alpha:]]' OR v2 !~ '[[:alpha:]]' THEN
      RAISE EXCEPTION 'Enter your first name and last name (up to 60 characters each).';
    END IF;
    UPDATE public.profiles SET first_name = v, last_name = v2, name = v || ' ' || v2 WHERE user_id = uid;

  ELSIF action = 'sync_contact' THEN
    -- The sign-in record is the source of truth: the profile copies it only after verification succeeded there.
    UPDATE public.profiles pr SET email = u.email,
      phone = CASE WHEN u.phone_confirmed_at IS NOT NULL AND coalesce(u.phone,'') <> '' THEN '+' || u.phone ELSE pr.phone END,
      phone_verified_at = CASE WHEN coalesce(u.phone,'') <> '' THEN u.phone_confirmed_at ELSE pr.phone_verified_at END
    FROM auth.users u WHERE u.id = uid AND pr.user_id = uid;

  ELSIF action = 'save_address' THEN
    IF coalesce(payload->>'kind','') NOT IN ('residential','business') THEN RAISE EXCEPTION 'Choose residential or business.'; END IF;
    IF length(btrim(coalesce(payload->>'line1',''))) NOT BETWEEN 1 AND 200 OR length(btrim(coalesce(payload->>'city',''))) NOT BETWEEN 1 AND 100 THEN RAISE EXCEPTION 'Enter the address line and the city.'; END IF;
    IF upper(coalesce(payload->>'country','')) !~ '^[A-Z]{2}$' THEN RAISE EXCEPTION 'Choose a country.'; END IF;
    IF length(coalesce(payload->>'line2','')) > 200 OR length(coalesce(payload->>'region','')) > 100 OR length(coalesce(payload->>'postal_code','')) > 20
       OR length(coalesce(payload->>'label','')) > 60 OR length(coalesce(payload->>'recipient','')) > 120 THEN RAISE EXCEPTION 'One of the address fields is too long.'; END IF;
    IF nullif(payload->>'id','') IS NULL THEN
      SELECT count(*) INTO n FROM public.account_addresses WHERE user_id = uid;
      IF n >= 10 THEN RAISE EXCEPTION 'You can save up to 10 addresses. Delete one first.'; END IF;
      IF coalesce((payload->>'is_primary')::boolean, false) OR n = 0 THEN UPDATE public.account_addresses SET is_primary = false WHERE user_id = uid AND is_primary; END IF;
      INSERT INTO public.account_addresses (user_id, kind, label, recipient, line1, line2, city, region, postal_code, country, is_primary)
      VALUES (uid, payload->>'kind', nullif(btrim(payload->>'label'),''), nullif(btrim(payload->>'recipient'),''), btrim(payload->>'line1'), nullif(btrim(payload->>'line2'),''),
        btrim(payload->>'city'), nullif(btrim(payload->>'region'),''), nullif(btrim(payload->>'postal_code'),''), upper(payload->>'country'), coalesce((payload->>'is_primary')::boolean, false) OR n = 0);
    ELSE
      SELECT * INTO a FROM public.account_addresses WHERE id = (payload->>'id')::uuid AND user_id = uid FOR UPDATE;
      IF NOT FOUND THEN RAISE EXCEPTION 'Address not found.'; END IF;
      IF coalesce((payload->>'is_primary')::boolean, false) AND NOT a.is_primary THEN UPDATE public.account_addresses SET is_primary = false WHERE user_id = uid AND is_primary; END IF;
      UPDATE public.account_addresses SET kind = payload->>'kind', label = nullif(btrim(payload->>'label'),''), recipient = nullif(btrim(payload->>'recipient'),''), line1 = btrim(payload->>'line1'),
        line2 = nullif(btrim(payload->>'line2'),''), city = btrim(payload->>'city'), region = nullif(btrim(payload->>'region'),''), postal_code = nullif(btrim(payload->>'postal_code'),''),
        country = upper(payload->>'country'), is_primary = a.is_primary OR coalesce((payload->>'is_primary')::boolean, false), updated_at = now() WHERE id = a.id;
    END IF;

  ELSIF action = 'set_primary_address' THEN
    SELECT * INTO a FROM public.account_addresses WHERE id = (payload->>'id')::uuid AND user_id = uid FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Address not found.'; END IF;
    UPDATE public.account_addresses SET is_primary = false WHERE user_id = uid AND is_primary AND id <> a.id;
    UPDATE public.account_addresses SET is_primary = true, updated_at = now() WHERE id = a.id;

  ELSIF action = 'delete_address' THEN
    DELETE FROM public.account_addresses WHERE id = (payload->>'id')::uuid AND user_id = uid RETURNING * INTO a;
    IF a.id IS NULL THEN RAISE EXCEPTION 'Address not found.'; END IF;
    IF a.is_primary THEN
      UPDATE public.account_addresses SET is_primary = true WHERE id = (SELECT id FROM public.account_addresses WHERE user_id = uid ORDER BY created_at LIMIT 1);
    END IF;
    IF p.billing_details->>'billing_address_id' = a.id::text THEN UPDATE public.profiles SET billing_details = billing_details - 'billing_address_id' WHERE user_id = uid; END IF;

  ELSIF action = 'save_privacy' THEN
    IF coalesce(payload->>'profile_visibility','') NOT IN ('public','restricted') THEN RAISE EXCEPTION 'Choose Public or Restricted.'; END IF;
    FOREACH k IN ARRAY ARRAY['show_online_status','show_work_history','usage_analytics'] LOOP
      IF jsonb_typeof(payload->k) IS DISTINCT FROM 'boolean' THEN RAISE EXCEPTION 'A privacy choice is missing.'; END IF;
    END LOOP;
    UPDATE public.profiles SET profile_visibility = payload->>'profile_visibility', show_online_status = (payload->>'show_online_status')::boolean,
      privacy_preferences = jsonb_build_object('show_work_history', payload->'show_work_history', 'usage_analytics', payload->'usage_analytics') WHERE user_id = uid;

  ELSIF action = 'block' THEN
    BEGIN target := (payload->>'user_id')::uuid; EXCEPTION WHEN OTHERS THEN target := NULL; END;
    IF target IS NULL OR target = uid OR NOT EXISTS (SELECT 1 FROM public.profiles WHERE user_id = target) THEN RAISE EXCEPTION 'This account cannot be blocked.'; END IF;
    IF EXISTS (SELECT 1 FROM public.user_team_roles WHERE user_id = target) THEN RAISE EXCEPTION 'The FrustFreeOps team cannot be blocked.'; END IF;
    INSERT INTO public.blocked_accounts (blocker_id, blocked_id) VALUES (uid, target) ON CONFLICT DO NOTHING;
    DELETE FROM public.favorite_workers WHERE client_id = uid AND worker_id = target;

  ELSIF action = 'unblock' THEN
    DELETE FROM public.blocked_accounts WHERE blocker_id = uid AND blocked_id = (payload->>'user_id')::uuid;

  ELSIF action = 'save_notifications' THEN
    FOREACH k IN ARRAY ARRAY['email','in_app','push'] LOOP
      IF jsonb_typeof(payload->'channels'->k) IS DISTINCT FROM 'boolean' THEN RAISE EXCEPTION 'A delivery channel choice is missing.'; END IF;
    END LOOP;
    FOREACH k IN ARRAY public.notification_category_keys() LOOP
      IF jsonb_typeof(payload->'categories'->k) IS DISTINCT FROM 'boolean' THEN RAISE EXCEPTION 'A notification choice is missing.'; END IF;
      cats := cats || jsonb_build_object(k, payload->'categories'->k);
    END LOOP;
    UPDATE public.profiles SET notification_preferences = jsonb_build_object(
      'channels', jsonb_build_object('email', payload->'channels'->'email', 'in_app', payload->'channels'->'in_app', 'push', payload->'channels'->'push'),
      'categories', cats) WHERE user_id = uid;

  ELSIF action = 'save_billing' THEN
    IF length(coalesce(payload->>'billing_name','')) > 120 OR length(coalesce(payload->>'company_name','')) > 120 THEN RAISE EXCEPTION 'Keep names under 120 characters.'; END IF;
    IF coalesce(payload->>'tax_id_type','') NOT IN ('','vat','gst','ein','other') THEN RAISE EXCEPTION 'Choose a valid tax registration type.'; END IF;
    IF coalesce(payload->>'tax_id','') <> '' AND (payload->>'tax_id') !~ '^[A-Za-z0-9 ./-]{4,40}$' THEN RAISE EXCEPTION 'Enter a tax registration number of 4 to 40 letters and digits.'; END IF;
    IF (coalesce(payload->>'tax_id','') = '') <> (coalesce(payload->>'tax_id_type','') = '') THEN RAISE EXCEPTION 'Enter both the tax registration type and number, or leave both empty.'; END IF;
    IF nullif(payload->>'billing_address_id','') IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.account_addresses WHERE id = (payload->>'billing_address_id')::uuid AND user_id = uid) THEN RAISE EXCEPTION 'Choose one of your saved addresses.'; END IF;
    UPDATE public.profiles SET billing_details = jsonb_strip_nulls(jsonb_build_object('billing_name', nullif(btrim(payload->>'billing_name'),''), 'company_name', nullif(btrim(payload->>'company_name'),''),
      'tax_id_type', nullif(payload->>'tax_id_type',''), 'tax_id', nullif(btrim(payload->>'tax_id'),''), 'billing_address_id', nullif(payload->>'billing_address_id',''))) WHERE user_id = uid;

  ELSIF action = 'remove_payment_method' THEN
    IF EXISTS (SELECT 1 FROM public.tasks t WHERE t.client_id = uid AND t.pricing_type = 'hourly' AND (t.status::text IN ('open','locked','submitted','agreement_pending') OR (t.hours_approved_at IS NOT NULL AND t.hourly_charge_status IS DISTINCT FROM 'paid' AND t.status::text NOT IN ('cancelled','taken_down','declined')))) THEN
      RAISE EXCEPTION 'Your saved card is still needed for an hourly project. Finish or cancel that project first.';
    END IF;
    DELETE FROM public.client_payment_methods WHERE user_id = uid;
    UPDATE public.profiles SET payment_method_on_file = false WHERE user_id = uid;

  ELSIF action = 'deactivate' THEN
    IF p.deactivated_at IS NOT NULL THEN RETURN public.account_settings_view(uid); END IF;
    obligations := public.account_obligations(uid);
    SELECT jsonb_agg(x) INTO blocking FROM jsonb_array_elements(obligations) x WHERE (x->>'blocks_deactivation')::boolean;
    IF blocking IS NOT NULL THEN RAISE EXCEPTION 'You cannot deactivate yet. %', (blocking->0->>'message') || ' ' || (blocking->0->>'action'); END IF;
    UPDATE public.profiles SET deactivated_at = now() WHERE user_id = uid;
    UPDATE public.recurring_task_schedules SET status = 'paused', updated_at = now() WHERE client_id = uid AND status = 'active';

  ELSIF action = 'reactivate' THEN
    UPDATE public.profiles SET deactivated_at = NULL WHERE user_id = uid;

  ELSIF action = 'verify_code' THEN
    IF coalesce(payload->>'purpose','') <> 'delete_account' THEN RAISE EXCEPTION 'Unknown verification.'; END IF;
    SELECT * INTO otp FROM public.account_otps WHERE user_id = uid AND purpose = payload->>'purpose' AND consumed_at IS NULL ORDER BY created_at DESC LIMIT 1 FOR UPDATE;
    IF NOT FOUND OR otp.expires_at < now() THEN RETURN jsonb_build_object('verified', false, 'expired', true, 'message', 'This code has expired. Request a new one.'); END IF;
    IF otp.verified_at IS NOT NULL THEN RETURN jsonb_build_object('verified', true); END IF;
    IF otp.attempts >= 5 THEN RETURN jsonb_build_object('verified', false, 'expired', true, 'message', 'Too many incorrect attempts. Request a new code.'); END IF;
    IF coalesce(payload->>'code','') !~ '^[0-9]{6}$' OR encode(sha256(convert_to((payload->>'code') || uid::text, 'UTF8')), 'hex') <> otp.code_hash THEN
      UPDATE public.account_otps SET attempts = attempts + 1 WHERE id = otp.id;
      RETURN jsonb_build_object('verified', false, 'expired', otp.attempts + 1 >= 5, 'message', CASE WHEN otp.attempts + 1 >= 5 THEN 'Too many incorrect attempts. Request a new code.' ELSE format('That code is not correct. %s attempt(s) left.', 4 - otp.attempts) END);
    END IF;
    UPDATE public.account_otps SET verified_at = now() WHERE id = otp.id;
    RETURN jsonb_build_object('verified', true);

  ELSIF action = 'request_deletion' THEN
    IF EXISTS (SELECT 1 FROM public.account_deletion_requests WHERE user_id = uid AND status IN ('pending','approved')) THEN RAISE EXCEPTION 'You already have a deletion request with our team.'; END IF;
    IF length(coalesce(payload->>'reason','')) > 1000 THEN RAISE EXCEPTION 'Keep the reason under 1,000 characters.'; END IF;
    SELECT * INTO otp FROM public.account_otps WHERE user_id = uid AND purpose = 'delete_account' AND consumed_at IS NULL AND verified_at > now() - interval '15 minutes' ORDER BY verified_at DESC LIMIT 1 FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Confirm the code we emailed you first. Codes are valid for 15 minutes after they are confirmed.'; END IF;
    obligations := public.account_obligations(uid);
    IF jsonb_array_length(obligations) > 0 THEN RAISE EXCEPTION 'Deletion is blocked. %', (obligations->0->>'message') || ' ' || (obligations->0->>'action'); END IF;
    INSERT INTO public.account_deletion_requests (user_id, reason, verified_at) VALUES (uid, nullif(btrim(payload->>'reason'),''), otp.verified_at);
    UPDATE public.account_otps SET consumed_at = now() WHERE id = otp.id;

  ELSIF action = 'cancel_deletion' THEN
    UPDATE public.account_deletion_requests SET status = 'cancelled', reviewed_at = now() WHERE user_id = uid AND status = 'pending';
    IF NOT FOUND THEN RAISE EXCEPTION 'There is no pending deletion request to cancel.'; END IF;

  ELSIF action = 'record_login' THEN
    -- Real sessions only: the time and device come from the sign-in record, the country only from the network edge when it reports one.
    BEGIN headers := nullif(current_setting('request.headers', true), '')::jsonb; EXCEPTION WHEN OTHERS THEN headers := NULL; END;
    v := upper(coalesce(headers->>'cf-ipcountry', ''));
    IF v !~ '^[A-Z]{2}$' OR v IN ('XX','T1') THEN v := NULL; END IF;
    INSERT INTO public.login_activity (user_id, session_id, signed_in_at, user_agent, country)
    SELECT uid, s.id, s.created_at, left(s.user_agent, 400), CASE WHEN s.id = sid THEN v END
    FROM auth.sessions s WHERE s.user_id = uid AND (s.id = sid OR s.not_after IS NULL OR s.not_after > now())
    ON CONFLICT (user_id, session_id) DO NOTHING;
    RETURN jsonb_build_object('recorded', true);

  ELSIF action = 'export' THEN
    RETURN public.account_export(uid);

  ELSE
    RAISE EXCEPTION 'Unknown settings action';
  END IF;
  RETURN public.account_settings_view(uid);
END $$;

-- 16. Team review of deletion requests ---------------------------------------
CREATE FUNCTION public.admin_deletion_requests() RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NOT public.is_admin() THEN RAISE EXCEPTION 'Team members only'; END IF;
  RETURN coalesce((SELECT jsonb_agg(jsonb_build_object('id', d.id, 'user_id', d.user_id, 'name', p.name, 'email', p.email, 'status', d.status, 'reason', d.reason,
      'requested_at', d.requested_at, 'verified_at', d.verified_at, 'reviewed_at', d.reviewed_at, 'review_note', d.review_note,
      'obligations', public.account_obligations(d.user_id)) ORDER BY (d.status = 'pending') DESC, d.requested_at DESC)
    FROM (SELECT * FROM public.account_deletion_requests ORDER BY requested_at DESC LIMIT 200) d LEFT JOIN public.profiles p ON p.user_id = d.user_id), '[]'::jsonb);
END $$;

-- Approval hides and pauses the account; it does not erase anything. Erasure is a separate manual step, recorded as "completed".
CREATE FUNCTION public.admin_review_deletion_request(_id uuid, _decision text, _note text DEFAULT NULL) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE uid uuid := (SELECT auth.uid()); d public.account_deletion_requests;
BEGIN
  IF NOT public.is_super_admin() THEN RAISE EXCEPTION 'Only super-admins can decide deletion requests'; END IF;
  IF _decision IS NULL OR _decision NOT IN ('approved','rejected','completed') THEN RAISE EXCEPTION 'Choose approve, reject or mark completed'; END IF;
  IF length(coalesce(_note,'')) > 1000 THEN RAISE EXCEPTION 'Keep the note under 1,000 characters'; END IF;
  SELECT * INTO d FROM public.account_deletion_requests WHERE id = _id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Request not found'; END IF;
  IF (_decision = 'approved' AND d.status <> 'pending') OR (_decision = 'rejected' AND d.status NOT IN ('pending','approved')) OR (_decision = 'completed' AND d.status <> 'approved') THEN
    RAISE EXCEPTION 'This request is % and cannot be marked %', d.status, _decision;
  END IF;
  IF _decision = 'approved' AND jsonb_array_length(public.account_obligations(d.user_id)) > 0 THEN RAISE EXCEPTION 'This account still has unsettled projects or money. Settle those first.'; END IF;
  IF _decision = 'rejected' AND length(btrim(coalesce(_note,''))) < 3 THEN RAISE EXCEPTION 'Add a short reason for the member'; END IF;
  UPDATE public.account_deletion_requests SET status = _decision, reviewed_by = uid, reviewed_at = now(), review_note = nullif(btrim(_note),'') WHERE id = d.id;
  IF _decision = 'approved' THEN UPDATE public.profiles SET deactivated_at = coalesce(deactivated_at, now()) WHERE user_id = d.user_id; END IF;
  BEGIN
    INSERT INTO public.admin_activity_log (admin_id, action_type, target_type, details) VALUES (uid, 'deletion_request_' || _decision, 'account', jsonb_build_object('request_id', d.id, 'user_id', d.user_id, 'note', nullif(btrim(_note),'')));
  EXCEPTION WHEN OTHERS THEN NULL;
  END;
END $$;

-- 17. Recurring: one end date, computed occurrence deadlines, publish on demand --
ALTER TABLE public.client_task_drafts ADD COLUMN IF NOT EXISTS deadline_at timestamptz;
COMMENT ON COLUMN public.client_task_drafts.deadline_at IS 'Deadline of this occurrence: the moment the next occurrence starts';

CREATE FUNCTION public.prepare_recurring_occurrence(_schedule_id uuid) RETURNS public.client_task_drafts LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE u uuid := public.require_client_tools(); r public.recurring_task_schedules; d public.client_task_drafts; i integer; n timestamptz;
BEGIN
  SELECT * INTO r FROM public.recurring_task_schedules WHERE id = _schedule_id AND client_id = u FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Schedule not found'; END IF;
  -- A posting that is already waiting is reused, so repeated clicks never create a second one.
  SELECT * INTO d FROM public.client_task_drafts WHERE schedule_id = r.id AND status IN ('draft','reviewing') ORDER BY occurrence_index LIMIT 1;
  IF FOUND THEN RETURN d; END IF;
  IF r.status <> 'active' THEN RAISE EXCEPTION 'Resume this schedule before preparing its next posting'; END IF;
  INSERT INTO public.client_task_drafts (client_id, schedule_id, occurrence_index, scheduled_at, configuration, deadline_at, read_at)
  VALUES (u, r.id, r.next_index, r.next_run_at, r.configuration || jsonb_build_object('deadline',''),
    public.recurring_occurrence(r.start_local, r.frequency, r.interval_days, r.next_index + 1, r.timezone), now())
  ON CONFLICT (schedule_id, occurrence_index) DO NOTHING RETURNING * INTO d;
  IF d.id IS NULL THEN
    SELECT * INTO d FROM public.client_task_drafts WHERE schedule_id = r.id AND occurrence_index = r.next_index;
    RETURN d;
  END IF;
  i := r.next_index + 1; n := public.recurring_occurrence(r.start_local, r.frequency, r.interval_days, i, r.timezone);
  UPDATE public.recurring_task_schedules SET next_index = i, next_run_at = n,
    status = CASE WHEN (r.max_occurrences IS NOT NULL AND i >= r.max_occurrences) OR (r.end_local IS NOT NULL AND n > (r.end_local AT TIME ZONE r.timezone)) THEN 'finished' ELSE 'active' END,
    updated_at = now() WHERE id = r.id;
  RETURN d;
END $$;

-- 18. Who may call what -------------------------------------------------------
REVOKE ALL ON FUNCTION public.is_blocked_between(uuid, uuid), public.members_connected(uuid, uuid), public.profile_discoverable(uuid), public.notification_allowed(uuid, text, text),
  public.apply_notification_preferences(), public.enforce_member_blocks(), public.notify_account(uuid, text, text, text, text, text), public.account_money_notices(),
  public.account_obligations(uuid), public.account_settings_view(uuid), public.account_export(uuid), public.email_copy_recipient_base(text, text, jsonb, jsonb)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.is_blocked_between(uuid, uuid), public.members_connected(uuid, uuid), public.profile_discoverable(uuid), public.notification_allowed(uuid, text, text),
  public.notify_account(uuid, text, text, text, text, text), public.account_obligations(uuid), public.account_settings_view(uuid), public.account_export(uuid),
  public.email_copy_recipient_base(text, text, jsonb, jsonb) TO service_role;
REVOKE ALL ON FUNCTION public.account_settings(text, jsonb), public.can_view_profile(uuid), public.mark_account_notifications(uuid, boolean), public.admin_deletion_requests(),
  public.admin_review_deletion_request(uuid, text, text), public.prepare_recurring_occurrence(uuid), public.notification_category(text), public.notification_category_keys() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.account_settings(text, jsonb), public.can_view_profile(uuid), public.mark_account_notifications(uuid, boolean), public.admin_deletion_requests(),
  public.admin_review_deletion_request(uuid, text, text), public.prepare_recurring_occurrence(uuid), public.notification_category(text), public.notification_category_keys() TO authenticated, service_role;

NOTIFY pgrst, 'reload schema';
