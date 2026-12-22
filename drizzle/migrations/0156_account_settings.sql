-- Settings are private even when a worker is listed. No direct API grants.
CREATE TABLE public.member_settings (
 user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
 first_name text, last_name text, addresses jsonb NOT NULL DEFAULT '[]',
 billing jsonb NOT NULL DEFAULT '{}', restricted boolean NOT NULL DEFAULT false,
 share_presence boolean NOT NULL DEFAULT true, email_alerts boolean NOT NULL DEFAULT true,
 projects boolean NOT NULL DEFAULT true, payments boolean NOT NULL DEFAULT true, messages boolean NOT NULL DEFAULT true,
 paused_at timestamptz, deletion_requested_at timestamptz
);
CREATE TABLE public.member_blocks (
 owner_id uuid REFERENCES auth.users(id) ON DELETE CASCADE,
 target_id uuid REFERENCES auth.users(id) ON DELETE CASCADE,
 PRIMARY KEY(owner_id,target_id), CHECK(owner_id<>target_id)
);
CREATE TABLE public.member_logins (
 session_id uuid PRIMARY KEY, user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
 signed_in_at timestamptz NOT NULL, device text
);
CREATE INDEX member_logins_recent ON public.member_logins(user_id,signed_in_at DESC);
ALTER TABLE public.member_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.member_blocks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.member_logins ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.member_settings,public.member_blocks,public.member_logins FROM PUBLIC,anon,authenticated;

CREATE FUNCTION public.record_member_login() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 INSERT INTO public.member_logins VALUES(NEW.id,NEW.user_id,NEW.created_at,left(NEW.user_agent,300)) ON CONFLICT DO NOTHING;
 DELETE FROM public.member_logins WHERE user_id=NEW.user_id AND signed_in_at<now()-interval '90 days';
 RETURN NEW;
END $$;
CREATE TRIGGER member_login AFTER INSERT ON auth.sessions FOR EACH ROW EXECUTE FUNCTION public.record_member_login();
INSERT INTO public.member_logins SELECT id,user_id,created_at,left(user_agent,300) FROM auth.sessions
 WHERE created_at>now()-interval '90 days' ON CONFLICT DO NOTHING;

-- Do not update the profile from unverified form input or auth metadata.
CREATE FUNCTION public.sync_verified_contact() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF NEW.email_confirmed_at IS NOT NULL AND NEW.email IS DISTINCT FROM OLD.email THEN
  UPDATE public.profiles SET email=NEW.email WHERE user_id=NEW.id;
 END IF;
 IF NEW.phone_confirmed_at IS NOT NULL AND NEW.phone IS DISTINCT FROM OLD.phone THEN
  UPDATE public.profiles SET phone=NEW.phone WHERE user_id=NEW.id;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER verified_contact AFTER UPDATE OF email,phone ON auth.users FOR EACH ROW EXECUTE FUNCTION public.sync_verified_contact();

-- Deleting an Auth session kills refresh tokens. Reject still-unexpired JWTs too.
CREATE FUNCTION public.member_request_guard() RETURNS void LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE u uuid:=auth.uid(); path text:=current_setting('request.path',true);
BEGIN
 IF auth.role() IS DISTINCT FROM 'authenticated' THEN RETURN; END IF;
 IF NOT EXISTS(SELECT FROM auth.sessions WHERE id=(auth.jwt()->>'session_id')::uuid AND user_id=u AND (not_after IS NULL OR not_after>now())) THEN
  RAISE EXCEPTION 'Session expired. Sign in again.' USING ERRCODE='28000';
 END IF;
 IF EXISTS(SELECT FROM public.member_settings WHERE user_id=u AND paused_at IS NOT NULL)
 AND path IS DISTINCT FROM '/rpc/account_settings' THEN
  RAISE EXCEPTION 'Account deactivated' USING ERRCODE='42501';
 END IF;
 IF coalesce(auth.jwt()->>'aal','aal1')<>'aal2' AND EXISTS(SELECT FROM auth.mfa_factors WHERE user_id=u AND status='verified') THEN
  RAISE EXCEPTION 'Complete two-step sign-in' USING ERRCODE='42501';
 END IF;
END $$;
DO $$ BEGIN
 IF EXISTS(SELECT FROM pg_roles,unnest(rolconfig) v WHERE rolname='authenticator' AND v LIKE 'pgrst.db_pre_request=%' AND v<>'pgrst.db_pre_request=public.member_request_guard') THEN
  RAISE EXCEPTION 'Chain the existing PostgREST pre-request hook before installing member_request_guard';
 END IF;
END $$;
ALTER ROLE authenticator SET pgrst.db_pre_request='public.member_request_guard';

CREATE FUNCTION public.allow_listing(target uuid, direct boolean DEFAULT false) RETURNS boolean
 LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT target=auth.uid() OR (direct AND (public.is_admin() OR
 EXISTS(SELECT FROM public.tasks t LEFT JOIN public.task_assignments a ON a.task_id=t.id
 WHERE (t.client_id=auth.uid() AND target IN(t.locked_by,a.worker_id)) OR (t.client_id=target AND auth.uid() IN(t.locked_by,a.worker_id))) OR
 EXISTS(SELECT FROM public.task_agreements g WHERE g.status IN ('accepted','pending') AND
 (g.client_id,g.worker_id) IN ((auth.uid(),target),(target,auth.uid())))))
 OR (NOT EXISTS(SELECT FROM public.member_settings WHERE user_id=target AND (restricted OR paused_at IS NOT NULL))
 AND NOT EXISTS(SELECT FROM public.member_blocks WHERE (owner_id,target_id) IN ((target,auth.uid()),(auth.uid(),target))))
$$;
REVOKE ALL ON FUNCTION public.allow_listing(uuid,boolean) FROM PUBLIC,anon,authenticated;

CREATE FUNCTION public.account_settings(action text,payload jsonb DEFAULT '{}') RETURNS jsonb
 LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE u uuid:=auth.uid(); p public.profiles; s public.member_settings; target uuid; item jsonb;
 first_name_in text:=btrim(payload->>'first'); last_name_in text:=btrim(payload->>'last');
BEGIN
 IF u IS NULL THEN RAISE EXCEPTION 'Sign in first'; END IF;
 SELECT * INTO p FROM public.profiles WHERE user_id=u FOR UPDATE;
 IF NOT FOUND OR p.access_revoked OR p.banned_at IS NOT NULL THEN RAISE EXCEPTION 'Account unavailable'; END IF;
 INSERT INTO public.member_settings(user_id) VALUES(u) ON CONFLICT DO NOTHING;
 SELECT * INTO s FROM public.member_settings WHERE user_id=u FOR UPDATE;
 IF action='status' THEN RETURN to_jsonb(s.paused_at IS NOT NULL); END IF;
 IF s.paused_at IS NOT NULL AND action IS DISTINCT FROM 'reactivate' THEN RAISE EXCEPTION 'Reactivate your account first'; END IF;
 IF action='personal' THEN
  IF length(coalesce(first_name_in,'')) NOT BETWEEN 1 AND 60 OR length(coalesce(last_name_in,'')) NOT BETWEEN 1 AND 60
   OR coalesce(payload->>'country','') !~ '^[A-Z]{2}$' OR NOT public.valid_registration_state(payload->>'country',btrim(payload->>'state'))
   OR length(payload->>'city')>100 OR length(payload->>'state')>100
   THEN RAISE EXCEPTION 'Enter both names and a valid country and location'; END IF;
  UPDATE public.profiles SET name=first_name_in||' '||last_name_in,country=payload->>'country',
   state=nullif(btrim(payload->>'state'),''),city=nullif(btrim(payload->>'city'),'') WHERE user_id=u;
  UPDATE public.member_settings SET first_name=first_name_in,last_name=last_name_in WHERE user_id=u;
 ELSIF action='addresses' THEN
  IF jsonb_typeof(payload) IS DISTINCT FROM 'array' OR jsonb_array_length(payload)>12 THEN RAISE EXCEPTION 'Save up to 12 addresses'; END IF;
  FOR item IN SELECT value FROM jsonb_array_elements(payload) LOOP
   IF coalesce(item->>'type','') NOT IN ('Residential','Business') OR length(btrim(coalesce(item->>'address',''))) NOT BETWEEN 5 AND 400 OR length(item::text)>700 THEN RAISE EXCEPTION 'Enter a full address'; END IF;
  END LOOP;
  UPDATE public.member_settings SET addresses=coalesce((SELECT jsonb_agg(jsonb_build_object('address',v->>'address','type',v->>'type')) FROM jsonb_array_elements(payload) v),'[]') WHERE user_id=u;
 ELSIF action='billing' THEN
  IF public.active_role(u)<>'client' OR length(payload->>'address')>400 OR length(payload->>'tax')>60 THEN RAISE EXCEPTION 'Check billing details and Client role'; END IF;
  UPDATE public.member_settings SET billing=jsonb_build_object('address',payload->>'address','tax',payload->>'tax') WHERE user_id=u;
 ELSIF action='privacy' THEN
  IF NOT (payload->>'share_presence')::boolean THEN UPDATE public.profiles SET last_seen_at=NULL WHERE user_id=u; END IF;
  UPDATE public.member_settings SET restricted=(payload->>'restricted')::boolean,share_presence=(payload->>'share_presence')::boolean WHERE user_id=u;
 ELSIF action='alerts' THEN
  UPDATE public.member_settings SET email_alerts=(payload->>'email_alerts')::boolean,projects=(payload->>'projects')::boolean,
   payments=(payload->>'payments')::boolean,messages=(payload->>'messages')::boolean WHERE user_id=u;
 ELSIF action IN ('block','unblock') THEN
  target:=(payload->>'target')::uuid;
  IF action='block' THEN
   IF NOT public.allow_listing(target,true) THEN RAISE EXCEPTION 'Profile unavailable'; END IF;
   INSERT INTO public.member_blocks VALUES(u,target) ON CONFLICT DO NOTHING;
  ELSE DELETE FROM public.member_blocks WHERE owner_id=u AND target_id=target; END IF;
 ELSIF action='export' THEN
  -- Generate only on the authenticated request. No reusable URL or shared file.
  RETURN jsonb_build_object('profile',(SELECT jsonb_object_agg(key,value) FROM jsonb_each(to_jsonb(p))
   WHERE key IN ('user_id','name','email','phone','created_at','work_categories','skills','other_tasks','rating_avg','wallet_balance',
    'payout_preference','country','city','state','agreed_to_terms','agreed_at','terms_accepted_at','plan','business_name','industry',
    'business_description','typical_needs','active_role','bio','portfolio_url','years_experience','avatar_url','verification_status')),
   'settings',to_jsonb(s),'roles',(SELECT jsonb_agg(role) FROM public.user_roles WHERE user_id=u),
   'projects',(SELECT jsonb_agg(jsonb_build_object('title',title,'created',created_at,'status',status,'price',price)) FROM public.tasks WHERE client_id=u OR locked_by=u),
   'withdrawals',(SELECT jsonb_agg(jsonb_build_object('date',requested_at,'status',status,'amount',amount)) FROM public.payout_requests WHERE worker_id=u));
 ELSIF action IN ('deactivate','delete') THEN
  IF action='delete' AND NOT EXISTS(SELECT FROM jsonb_array_elements(auth.jwt()->'amr') a
    WHERE a->>'method'='otp' AND (a->>'timestamp')::bigint>extract(epoch FROM now())-300)
    THEN RAISE EXCEPTION 'Verify a fresh sign-in code before requesting deletion'; END IF;
  IF EXISTS(SELECT FROM public.pending_task_posts WHERE client_id=u AND task_id IS NULL AND (paid_at IS NOT NULL OR payment_reference IS NOT NULL)) THEN
   RAISE EXCEPTION 'Contact support to reconcile a payment awaiting publication';
  END IF;
  IF EXISTS(SELECT FROM public.tasks WHERE u IN (client_id,locked_by) AND status='disputed') THEN RAISE EXCEPTION 'Resolve your dispute in My Tasks first'; END IF;
  IF EXISTS(SELECT FROM public.tasks WHERE u IN (client_id,locked_by) AND (status IN ('open','locked','submitted','payment_due','agreement_pending','scheduling_open','pending_price_review','price_finalized','needs_client_revision') OR hourly_charge_status IN ('processing','failed') OR refund_status IN ('pending','processing','failed')))
  OR EXISTS(SELECT FROM public.task_agreements WHERE u IN (client_id,worker_id) AND status='pending')
  THEN RAISE EXCEPTION 'Complete or cancel outstanding projects and settle charges in My Tasks first'; END IF;
  IF EXISTS(SELECT FROM public.payout_requests WHERE worker_id=u AND (status IN ('processing','pending','manual_review','reversal_pending') OR reconciliation_required))
  THEN RAISE EXCEPTION 'Check unsettled withdrawals in Wallet and contact support if delayed'; END IF;
  IF EXISTS(SELECT FROM public.task_refunds WHERE client_id=u AND status<>'completed') OR EXISTS(SELECT FROM public.tasks WHERE client_id=u AND paid_at IS NOT NULL AND received_payment_amount IS NULL) OR EXISTS(SELECT FROM public.task_extra_charges c JOIN public.tasks t ON t.id=c.task_id WHERE u IN(t.client_id,t.locked_by) AND c.status='pending')
  THEN RAISE EXCEPTION 'Contact support to settle outstanding payments or refunds'; END IF;
  IF action='delete' AND EXISTS(SELECT FROM public.tasks WHERE u IN (client_id,locked_by) AND status='approved' AND dispute_deadline>now()) THEN
   RAISE EXCEPTION 'Wait for the project dispute window shown in My Tasks to close';
  END IF;
  IF action='delete' AND p.wallet_balance<>0 THEN RAISE EXCEPTION 'Settle your balance in Wallet before deletion'; END IF;
  IF action='delete' AND p.whop_membership_id IS NOT NULL AND p.plan='pro' THEN RAISE EXCEPTION 'End your subscription in Payment & Billing first'; END IF;
  IF action='delete' THEN
   UPDATE public.member_settings SET deletion_requested_at=coalesce(deletion_requested_at,now()) WHERE user_id=u;
  ELSE
   UPDATE public.member_settings SET paused_at=now() WHERE user_id=u;
   DELETE FROM auth.sessions WHERE user_id=u AND id<>(auth.jwt()->>'session_id')::uuid;
  END IF;
 ELSIF action='reactivate' THEN UPDATE public.member_settings SET paused_at=NULL WHERE user_id=u;
 ELSIF action IS DISTINCT FROM 'read' THEN RAISE EXCEPTION 'Unknown account action';
 END IF;
 RETURN (SELECT to_jsonb(m) FROM public.member_settings m WHERE user_id=u) ||
  jsonb_build_object('blocked',coalesce((SELECT jsonb_agg(jsonb_build_object('id',target_id,'name',b.name)) FROM public.member_blocks JOIN public.profiles b ON b.user_id=target_id WHERE owner_id=u),'[]'),
  'logins',coalesce((SELECT jsonb_agg(l) FROM (SELECT signed_in_at,device FROM public.member_logins WHERE user_id=u ORDER BY signed_in_at DESC LIMIT 20) l),'[]'));
END $$;
REVOKE ALL ON FUNCTION public.account_settings(text,jsonb) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.account_settings(text,jsonb) TO authenticated;

CREATE OR REPLACE FUNCTION public.worker_public_profile(_worker_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$ DECLARE result jsonb; BEGIN IF (select auth.uid()) IS NULL THEN RAISE EXCEPTION 'Sign in required'; END IF; SELECT jsonb_build_object('user_id',p.user_id,'name',p.name,'avatar_url',p.avatar_url,'rating_avg',public.public_worker_rating(p.user_id),'last_seen_at',p.last_seen_at,'verified',public.worker_payout_verified(p.user_id),'joined_at',p.created_at,'bio',p.bio,'portfolio_url',p.portfolio_url,'years_experience',p.years_experience,'work_categories',p.work_categories,'skills',p.skills,'rehire_percent',(SELECT CASE WHEN count(*)>=5 AND count(r.would_rehire)>0 THEN round(100.0*count(*) FILTER(WHERE r.would_rehire)/count(r.would_rehire)) ELSE NULL END FROM public.ratings r WHERE r.ratee_id=p.user_id AND public.rating_is_visible(r.status,r.created_at)), 'history',coalesce((SELECT jsonb_agg(h ORDER BY h.started_at DESC) FROM (SELECT t.id,t.title,t.category,coalesce(t.approved_price,t.price) AS price,CASE WHEN t.locked_by=p.user_id THEN t.status::text ELSE 'released' END AS status,min(ta.locked_at) AS started_at,(SELECT r.factor_average FROM public.ratings r WHERE r.task_id=t.id AND r.ratee_id=p.user_id AND public.rating_is_visible(r.status,r.created_at) ORDER BY r.created_at DESC LIMIT 1) AS score,(SELECT r.comment FROM public.ratings r WHERE r.task_id=t.id AND r.ratee_id=p.user_id AND public.rating_is_visible(r.status,r.created_at) ORDER BY r.created_at DESC LIMIT 1) AS comment FROM public.task_assignments ta JOIN public.tasks t ON t.id=ta.task_id WHERE ta.worker_id=p.user_id GROUP BY t.id) h),'[]')) INTO result FROM public.profiles p JOIN public.user_roles ur ON ur.user_id=p.user_id AND ur.role='worker' WHERE public.allow_listing(p.user_id,true) AND p.user_id=_worker_id; IF result IS NULL THEN RAISE EXCEPTION 'Worker not found'; END IF; RETURN result; END $function$;

CREATE OR REPLACE FUNCTION public.worker_directory(_sort text DEFAULT 'rating'::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$ BEGIN IF (select auth.uid()) IS NULL THEN RAISE EXCEPTION 'Sign in required'; END IF; RETURN coalesce((SELECT jsonb_agg(w ORDER BY CASE WHEN _sort='completed' THEN w.completed_count END DESC NULLS LAST,w.rating_avg DESC,w.completed_count DESC,w.name) FROM (SELECT p.user_id,p.name,public.public_worker_rating(p.user_id) AS rating_avg,p.last_seen_at,public.worker_payout_verified(p.user_id) AS verified,p.work_categories,p.skills,p.bio,p.portfolio_url,p.years_experience,(SELECT count(*) FROM public.tasks t WHERE t.locked_by=p.user_id AND t.status IN ('approved','resolved'))::int AS completed_count,(SELECT count(*) FROM public.ratings r WHERE r.ratee_id=p.user_id AND public.rating_is_visible(r.status,r.created_at))::int AS rating_count FROM public.profiles p JOIN public.user_roles ur ON ur.user_id=p.user_id AND ur.role='worker' WHERE public.allow_listing(p.user_id)) w),'[]'); END $function$;

CREATE OR REPLACE FUNCTION public.browse_rated_workers(_page integer DEFAULT 0, _min_rating numeric DEFAULT 4.2)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE m numeric := greatest(coalesce(_min_rating,0),0);
BEGIN
 IF (select auth.uid()) IS NULL OR public.current_plan()<>'pro' OR NOT EXISTS(SELECT 1 FROM public.user_roles WHERE user_id=(select auth.uid()) AND role='client') THEN RAISE EXCEPTION 'Pro clients only'; END IF;
 RETURN jsonb_build_object('total',(SELECT count(*) FROM public.profiles p JOIN public.user_roles r ON r.user_id=p.user_id WHERE public.allow_listing(p.user_id) AND r.role='worker' AND public.worker_payout_verified(p.user_id) AND p.user_id<>(select auth.uid()) AND public.public_worker_rating(p.user_id)>=m),
 'workers',coalesce((SELECT jsonb_agg(w ORDER BY w.rating_avg DESC,w.name,w.user_id) FROM (SELECT p.user_id,p.name,public.public_worker_rating(p.user_id) AS rating_avg,public.worker_payout_verified(p.user_id) AS verified,p.work_categories,p.skills,p.bio,p.years_experience FROM public.profiles p JOIN public.user_roles r ON r.user_id=p.user_id WHERE public.allow_listing(p.user_id) AND r.role='worker' AND public.worker_payout_verified(p.user_id) AND p.user_id<>(select auth.uid()) AND public.public_worker_rating(p.user_id)>=m ORDER BY public.public_worker_rating(p.user_id) DESC,p.name,p.user_id LIMIT 25 OFFSET greatest(coalesce(_page,0),0)*25) w),'[]'::jsonb));
END $function$;

CREATE OR REPLACE FUNCTION public.touch_last_seen()
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
BEGIN
  IF (select auth.uid()) IS NULL THEN RETURN; END IF;
  UPDATE public.profiles SET last_seen_at=now()
   WHERE NOT EXISTS(SELECT FROM public.member_settings m WHERE m.user_id=auth.uid() AND NOT m.share_presence) AND user_id=(select auth.uid()) AND (last_seen_at IS NULL OR last_seen_at < now()-interval '1 minute');
END $function$;

CREATE OR REPLACE FUNCTION public.current_plan()
 RETURNS text
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$ SELECT coalesce((SELECT plan FROM public.profiles WHERE public.active_role(auth.uid())='client' AND user_id=(select auth.uid())),'free') $function$;

CREATE OR REPLACE FUNCTION public.quote_access(_user_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  SELECT coalesce((SELECT coalesce(p.plan,'free')='pro' AND public.active_role(_user_id)='client' FROM public.profiles p WHERE p.user_id=_user_id), false);
$function$;

CREATE OR REPLACE FUNCTION public.feature_access_for(_user uuid, _key text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  SELECT EXISTS (
    SELECT 1 FROM public.feature_flags f JOIN public.profiles p ON p.user_id = _user
    WHERE f.feature_key = _key AND f.enabled AND f.audience <> 'disabled'
      AND (f.starts_at IS NULL OR f.starts_at <= now()) AND (f.ends_at IS NULL OR f.ends_at > now())
      AND p.banned_at IS NULL AND NOT coalesce(p.access_revoked, false)
      AND (NOT f.requires_pro OR (p.plan = 'pro' AND public.active_role(_user)='client'))
      AND CASE f.audience
        WHEN 'internal' THEN EXISTS (SELECT 1 FROM public.user_team_roles t WHERE t.user_id = _user)
        WHEN 'founding' THEN public.active_role(_user) = ANY (f.allowed_roles) AND EXISTS (SELECT 1 FROM public.founding_members m WHERE m.user_id = _user AND m.status = 'active')
        WHEN 'selected' THEN public.active_role(_user) = ANY (f.allowed_roles) AND _user = ANY (f.selected_users)
        WHEN 'everyone' THEN public.active_role(_user) = ANY (f.allowed_roles)
        ELSE false END)
$function$;

CREATE OR REPLACE FUNCTION public.switch_active_role(_role app_role)
 RETURNS app_role
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE uid uuid := (select auth.uid());
BEGIN
 IF uid IS NULL THEN RAISE EXCEPTION 'Sign in required'; END IF;
 IF EXISTS(SELECT FROM public.profiles WHERE user_id=uid AND (access_revoked OR banned_at IS NOT NULL)) THEN RAISE EXCEPTION 'Account unavailable'; END IF;
 IF _role IS NULL THEN RAISE EXCEPTION 'Choose Client or Worker'; END IF;
 PERFORM 1 FROM public.profiles WHERE user_id=uid FOR UPDATE;
 IF NOT FOUND OR NOT EXISTS(SELECT 1 FROM public.user_roles WHERE user_id=uid) THEN RAISE EXCEPTION 'Account setup is incomplete'; END IF;
 INSERT INTO public.user_roles(user_id, role) VALUES(uid, _role) ON CONFLICT (user_id, role) DO NOTHING;
 UPDATE public.profiles SET active_role=_role WHERE user_id=uid;
 RETURN _role;
END $function$;

-- Alerts are optional. The task, conversation and financial ledger remain intact.
CREATE FUNCTION public.member_alert_allowed(u uuid, src text, kind text, email boolean)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT coalesce((SELECT paused_at IS NULL AND (NOT email OR email_alerts) AND
 CASE WHEN src IN ('direct','support') OR kind ~* '(message|reply)' THEN messages
 WHEN kind IN ('payment_update','refund_update','withdrawal_update') THEN payments
 ELSE projects END FROM public.member_settings WHERE user_id=u),true)
$$;
REVOKE ALL ON FUNCTION public.member_alert_allowed(uuid,text,text,boolean) FROM PUBLIC,anon,authenticated;

CREATE FUNCTION public.filter_member_alert() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF NOT public.member_alert_allowed((to_jsonb(NEW)->>TG_ARGV[0])::uuid,TG_ARGV[1],NEW.kind,false) THEN
  NEW.cleared_at:=now(); NEW.read_at:=now();
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER zz_member_alert BEFORE INSERT OR UPDATE OF created_at,body ON public.worker_notifications FOR EACH ROW EXECUTE FUNCTION public.filter_member_alert('worker_id','task');
CREATE TRIGGER zz_member_alert BEFORE INSERT OR UPDATE OF created_at,body ON public.quote_notifications FOR EACH ROW EXECUTE FUNCTION public.filter_member_alert('user_id','quote');

-- Wallet events are account-wide, so no synthetic task ID.
ALTER TABLE public.worker_notifications ALTER COLUMN task_id DROP NOT NULL;
DO $$ DECLARE allowed text;
BEGIN
 SELECT pg_get_expr(conbin,conrelid) INTO allowed FROM pg_constraint WHERE conrelid='public.worker_notifications'::regclass AND conname='worker_notifications_kind_check';
 ALTER TABLE public.worker_notifications DROP CONSTRAINT worker_notifications_kind_check;
 EXECUTE format('ALTER TABLE public.worker_notifications ADD CONSTRAINT worker_notifications_kind_check CHECK ((task_id IS NOT NULL AND (%s OR kind IN (''project_opened'',''project_completed'',''payment_update'',''refund_update''))) OR (task_id IS NULL AND kind=''withdrawal_update''))',allowed);
END $$;
CREATE FUNCTION public.member_event() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF TG_TABLE_NAME='payout_requests' THEN
  IF TG_OP='INSERT' OR OLD.status IS DISTINCT FROM NEW.status THEN
   INSERT INTO public.worker_notifications(worker_id,kind,title,body) VALUES(NEW.worker_id,'withdrawal_update','Withdrawal update','Status — '||replace(NEW.status,'_',' ')||'. Check Wallet for details.');
  END IF;
 ELSE
  IF TG_OP='INSERT' OR NEW.status IS DISTINCT FROM OLD.status THEN
   IF NEW.status IN ('open','approved','resolved') THEN
    INSERT INTO public.worker_notifications(worker_id,task_id,kind,title,body)
     SELECT DISTINCT person,NEW.id,CASE WHEN NEW.status='open' THEN 'project_opened' ELSE 'project_completed' END,NEW.title,
      CASE WHEN NEW.status='open' THEN 'Your project is open.' ELSE 'The project is complete.' END
     FROM unnest(ARRAY[NEW.client_id,NEW.locked_by]) person WHERE person IS NOT NULL
     ON CONFLICT(worker_id,task_id,kind) DO NOTHING;
   END IF;
  END IF;
  IF (NEW.paid_at IS NOT NULL AND (TG_OP='INSERT' OR OLD.paid_at IS NULL)) OR
     (NEW.hourly_charge_status IS NOT NULL AND NEW.hourly_charge_status IS DISTINCT FROM OLD.hourly_charge_status) THEN
   INSERT INTO public.worker_notifications(worker_id,task_id,kind,title,body) VALUES(NEW.client_id,NEW.id,'payment_update',NEW.title,'Payment status updated. Check My Tasks for details.')
   ON CONFLICT(worker_id,task_id,kind) DO UPDATE SET created_at=now(),read_at=NULL,cleared_at=NULL;
  END IF;
  IF NEW.refund_status IS NOT NULL AND NEW.refund_status IS DISTINCT FROM OLD.refund_status THEN
   INSERT INTO public.worker_notifications(worker_id,task_id,kind,title,body) VALUES(NEW.client_id,NEW.id,'refund_update',NEW.title,'Refund status — '||NEW.refund_status)
   ON CONFLICT(worker_id,task_id,kind) DO UPDATE SET created_at=now(),read_at=NULL,cleared_at=NULL,body=excluded.body;
  END IF;
 END IF;
 RETURN NULL;
END $$;
CREATE TRIGGER account_task_event AFTER INSERT OR UPDATE OF status,paid_at,hourly_charge_status,refund_status ON public.tasks FOR EACH ROW EXECUTE FUNCTION public.member_event();
CREATE TRIGGER account_payout_event AFTER INSERT OR UPDATE OF status ON public.payout_requests FOR EACH ROW EXECUTE FUNCTION public.member_event();

CREATE OR REPLACE FUNCTION public.email_notify()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE cfg public.push_config; o jsonb; who uuid; src text := TG_ARGV[0];
BEGIN
  BEGIN
    IF TG_OP = 'UPDATE' THEN o := to_jsonb(OLD); END IF;
    who := public.email_copy_recipient(src, TG_OP, to_jsonb(NEW), o);
    IF who IS NULL OR NOT public.member_alert_allowed(who,src,to_jsonb(NEW)->>'kind',true) THEN RETURN NULL; END IF;
    SELECT * INTO cfg FROM public.push_config LIMIT 1;
    IF NOT FOUND THEN RETURN NULL; END IF;
    PERFORM net.http_post(
      url := cfg.email_function_url,
      body := jsonb_build_object('source', src, 'id', NEW.id),
      headers := jsonb_build_object('Content-Type', 'application/json', 'x-push-token', cfg.dispatch_token),
      timeout_milliseconds := 8000);
  EXCEPTION WHEN OTHERS THEN NULL;
  END;
  RETURN NULL;
END $function$;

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
    IF who IS NULL OR NOT public.member_alert_allowed(who,src,r->>'kind',false) OR NOT EXISTS (SELECT 1 FROM public.push_subscriptions s WHERE s.user_id = who) THEN RETURN NULL; END IF;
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
NOTIFY pgrst,'reload config'; NOTIFY pgrst,'reload schema';

-- Ignore untrusted phone metadata when an account is created.
CREATE OR REPLACE FUNCTION public.create_account_profile_and_role()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
 selected_role public.app_role;
 selected_name text;
 selected_country text;
 selected_state text;
 categories text[] := '{}';
 skill_tags text[] := '{}';
BEGIN
 IF NEW.raw_user_meta_data -> 'agreed_to_terms' IS DISTINCT FROM 'true'::jsonb THEN RAISE EXCEPTION 'You must agree to the Terms of Service and Privacy Policy to create an account'; END IF;
 selected_name := NULLIF(BTRIM(COALESCE(NEW.raw_user_meta_data ->> 'name', '')), '');
 IF selected_name IS NULL THEN RAISE EXCEPTION 'A name is required to create an account'; END IF;
 IF NULLIF(BTRIM(COALESCE(NEW.email, '')), '') IS NULL THEN RAISE EXCEPTION 'An email address is required to create an account'; END IF;
 selected_role := NULLIF(NEW.raw_user_meta_data ->> 'role', '')::public.app_role;
 IF selected_role IS NULL OR selected_role NOT IN ('client'::public.app_role, 'worker'::public.app_role) THEN RAISE EXCEPTION 'Choose a valid account type'; END IF;
 selected_country := UPPER(NULLIF(BTRIM(COALESCE(NEW.raw_user_meta_data ->> 'country', '')), ''));
 IF selected_country IS NULL OR NOT (selected_country = ANY(string_to_array('AD AE AF AG AL AM AO AR AT AU AZ BA BB BD BE BF BG BH BI BJ BN BO BR BS BT BW BY BZ CA CD CF CG CH CI CL CM CN CO CR CU CV CY CZ DE DJ DK DM DO DZ EC EE EG ER ES ET FI FJ FM FR GA GB GD GE GH GM GN GQ GR GT GW GY HK HN HR HT HU ID IE IL IN IQ IR IS IT JM JO JP KE KG KH KI KM KN KP KR KW KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MG MH MK ML MM MN MO MR MT MU MV MW MX MY MZ NA NE NG NI NL NO NP NR NZ OM PA PE PG PH PK PL PR PS PT PW PY QA RO RS RU RW SA SB SC SD SE SG SI SK SL SM SN SO SR SS ST SV SY SZ TD TG TH TJ TL TM TN TO TR TT TV TW TZ UA UG US UY UZ VA VC VE VN VU WS XK YE ZA ZM ZW', ' '))) THEN RAISE EXCEPTION 'Select a valid country to create an account'; END IF;
 selected_state := NULLIF(BTRIM(COALESCE(NEW.raw_user_meta_data ->> 'state', '')), '');
 IF NOT public.valid_registration_state(selected_country, selected_state) THEN RAISE EXCEPTION 'Select a valid state for your country to create an account'; END IF;
 IF jsonb_typeof(NEW.raw_user_meta_data -> 'work_categories') = 'array' THEN
 SELECT COALESCE(array_agg(DISTINCT value), '{}') INTO categories FROM jsonb_array_elements_text(NEW.raw_user_meta_data -> 'work_categories') WHERE value IN ('Data Entry','Customer Support','Research','Content Writing','Design','Virtual Assistance','Social Media','Translation','Other');
 END IF;
 IF selected_role = 'worker'::public.app_role AND jsonb_typeof(NEW.raw_user_meta_data -> 'skills') = 'array' THEN
 SELECT COALESCE(array_agg(DISTINCT BTRIM(value)), '{}') INTO skill_tags FROM jsonb_array_elements_text(NEW.raw_user_meta_data -> 'skills') WHERE BTRIM(value) <> '';
 END IF;
 INSERT INTO public.profiles (user_id, name, email, phone, work_categories, skills, other_tasks, country, state, agreed_to_terms, agreed_at)
 VALUES (NEW.id, selected_name, NEW.email, CASE WHEN NEW.phone_confirmed_at IS NOT NULL THEN NEW.phone END, categories, skill_tags,
 CASE WHEN selected_role = 'worker'::public.app_role THEN NULLIF(BTRIM(COALESCE(NEW.raw_user_meta_data ->> 'other_tasks', '')), '') ELSE NULL END, selected_country, selected_state, true, statement_timestamp());
 INSERT INTO public.user_roles (user_id, role) VALUES (NEW.id, selected_role);
 RETURN NEW;
END;
$function$;
