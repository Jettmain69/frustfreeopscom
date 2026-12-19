-- FrustFreeOps Founding 1,000: permanent membership numbers, statuses, audit history, welcome notice and email,
-- early access switches and staff tools. Extends founding_members / founding_settings; nothing is duplicated.

-- 1. The membership record ------------------------------------------------------------------------------------
ALTER TABLE public.founding_members
  ADD COLUMN id uuid NOT NULL DEFAULT gen_random_uuid(),
  -- FFO-C-0001 / FFO-F-0001. Generated from the role and serial, so nobody can ever set or change it.
  ADD COLUMN membership_code text GENERATED ALWAYS AS ('FFO-' || CASE WHEN role = 'client'::public.app_role THEN 'C' ELSE 'F' END || '-' || lpad(seat::text, 4, '0')) STORED,
  ADD COLUMN status text NOT NULL DEFAULT 'active',
  ADD COLUMN suspended_at timestamptz,
  ADD COLUMN status_reason text,
  ADD COLUMN account_hold boolean NOT NULL DEFAULT false, -- suspended only because the account itself is banned or suspended
  ADD COLUMN celebrated_at timestamptz,
  ADD COLUMN notice_read_at timestamptz,
  ADD COLUMN notice_cleared_at timestamptz,
  ADD COLUMN welcome_requests integer NOT NULL DEFAULT 0;
UPDATE public.founding_members SET status = 'revoked', status_reason = revoke_reason WHERE revoked_at IS NOT NULL;
ALTER TABLE public.founding_members
  ADD CONSTRAINT founding_members_id_key UNIQUE (id),
  ADD CONSTRAINT founding_members_code_key UNIQUE (membership_code),
  ADD CONSTRAINT founding_members_status_check CHECK (status IN ('active', 'suspended', 'revoked')),
  ADD CONSTRAINT founding_members_revoked_check CHECK ((status = 'revoked') = (revoked_at IS NOT NULL)),
  ADD CONSTRAINT founding_members_seat_cap CHECK (seat BETWEEN 1 AND 500);
ALTER TABLE public.founding_settings ADD CONSTRAINT founding_settings_cap_limit CHECK (client_cap <= 500 AND worker_cap <= 500);
COMMENT ON COLUMN public.founding_members.seat IS 'Permanent membership serial within the role (1-500). Never reassigned, transferred or recycled.';

-- The number, role and award dates are permanent, and a membership row is never deleted (its serial stays consumed).
CREATE FUNCTION public.guard_founding_member() RETURNS trigger LANGUAGE plpgsql SET search_path TO '' AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN RAISE EXCEPTION 'Founding memberships are permanent records and cannot be deleted'; END IF;
  IF NEW.user_id IS DISTINCT FROM OLD.user_id OR NEW.role IS DISTINCT FROM OLD.role OR NEW.seat IS DISTINCT FROM OLD.seat OR NEW.id IS DISTINCT FROM OLD.id
    OR NEW.awarded_at IS DISTINCT FROM OLD.awarded_at OR NEW.qualified_at IS DISTINCT FROM OLD.qualified_at THEN
    RAISE EXCEPTION 'A founding membership number, role and award date can never be changed';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER guard_founding_member BEFORE UPDATE OR DELETE ON public.founding_members FOR EACH ROW EXECUTE FUNCTION public.guard_founding_member();

-- 2. Locked allocation counters: the last serial ever handed out per role. Only ever goes up.
CREATE TABLE public.founding_membership_counters (
  role public.app_role PRIMARY KEY,
  last_assigned_number integer NOT NULL DEFAULT 0 CHECK (last_assigned_number BETWEEN 0 AND 500),
  updated_at timestamptz NOT NULL DEFAULT now()
);
INSERT INTO public.founding_membership_counters (role, last_assigned_number)
SELECT r.role, coalesce((SELECT max(m.seat) FROM public.founding_members m WHERE m.role = r.role), 0) FROM unnest(enum_range(NULL::public.app_role)) AS r(role);
CREATE FUNCTION public.guard_founding_counter() RETURNS trigger LANGUAGE plpgsql SET search_path TO '' AS $$
BEGIN
  IF TG_OP = 'DELETE' OR NEW.role IS DISTINCT FROM OLD.role OR NEW.last_assigned_number < OLD.last_assigned_number THEN RAISE EXCEPTION 'Membership serials are never released or reused'; END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER guard_founding_counter BEFORE UPDATE OR DELETE ON public.founding_membership_counters FOR EACH ROW EXECUTE FUNCTION public.guard_founding_counter();

-- 3. Append-only history of every membership change. No personal or financial data: an account id, the code and a reason.
CREATE TABLE public.founding_membership_audit (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id uuid,
  membership_code text,
  action text NOT NULL,
  previous_status text,
  new_status text,
  reason text,
  performed_by uuid, -- NULL: the system
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX founding_membership_audit_user_idx ON public.founding_membership_audit (user_id, created_at DESC);
CREATE FUNCTION public.guard_founding_audit() RETURNS trigger LANGUAGE plpgsql SET search_path TO '' AS $$
BEGIN RAISE EXCEPTION 'Founding membership history is append-only'; END $$;
CREATE TRIGGER guard_founding_audit BEFORE UPDATE OR DELETE ON public.founding_membership_audit FOR EACH ROW EXECUTE FUNCTION public.guard_founding_audit();

-- 4. Early access switches, reusable for any future feature.
CREATE TABLE public.feature_flags (
  feature_key text PRIMARY KEY CHECK (feature_key ~ '^[a-z][a-z0-9_]{2,59}$'),
  feature_name text NOT NULL CHECK (btrim(feature_name) <> ''),
  description text NOT NULL DEFAULT '',
  enabled boolean NOT NULL DEFAULT false,
  audience text NOT NULL DEFAULT 'disabled' CHECK (audience IN ('disabled', 'internal', 'founding', 'selected', 'everyone')),
  allowed_roles public.app_role[] NOT NULL DEFAULT '{client,worker}',
  requires_pro boolean NOT NULL DEFAULT false, -- a paid feature stays paid: early access never replaces the plan check
  selected_users uuid[] NOT NULL DEFAULT '{}',
  starts_at timestamptz,
  ends_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid
);

ALTER TABLE public.founding_membership_counters ENABLE ROW LEVEL SECURITY; -- no policies: functions only
ALTER TABLE public.founding_membership_audit ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.feature_flags ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.founding_membership_counters, public.founding_membership_audit, public.feature_flags FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.founding_membership_counters, public.founding_membership_audit, public.feature_flags TO service_role;

-- Badges show only while the membership is active.
DROP POLICY "Signed-in members can see current founding badges" ON public.founding_members;
CREATE POLICY "Signed-in members can see active founding badges" ON public.founding_members FOR SELECT TO authenticated USING (status = 'active');

-- 5. Eligibility ---------------------------------------------------------------------------------------------
-- One award per identity: the same mailbox written another way (plus-tags, Gmail dots) is the same person.
CREATE FUNCTION public.founding_identity_key(_email text) RETURNS text LANGUAGE sql IMMUTABLE SET search_path TO '' AS $$
  SELECT CASE WHEN e IS NULL OR position('@' IN e) = 0 THEN NULL ELSE
    (CASE WHEN split_part(e, '@', 2) IN ('gmail.com', 'googlemail.com') THEN replace(split_part(split_part(e, '@', 1), '+', 1), '.', '') ELSE split_part(split_part(e, '@', 1), '+', 1) END)
    || '@' || CASE WHEN split_part(e, '@', 2) = 'googlemail.com' THEN 'gmail.com' ELSE split_part(e, '@', 2) END END
  FROM (SELECT nullif(lower(btrim(_email)), '') AS e) x
$$;

CREATE OR REPLACE FUNCTION public.founding_check(_user uuid) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO '' AS $$
DECLARE p public.profiles; confirmed timestamptz; r public.app_role; missing text[] := '{}'; genuine boolean; twin uuid; k text;
BEGIN
  SELECT * INTO p FROM public.profiles WHERE user_id = _user;
  IF NOT FOUND THEN RETURN jsonb_build_object('eligible', false, 'genuine', false, 'missing', '[]'::jsonb); END IF;
  SELECT u.email_confirmed_at INTO confirmed FROM auth.users u WHERE u.id = _user;
  r := public.founding_role_for(_user);
  genuine := p.banned_at IS NULL AND NOT coalesce(p.access_revoked, false)
    AND NOT EXISTS (SELECT 1 FROM public.user_team_roles s WHERE s.user_id = _user)
    AND NOT EXISTS (SELECT 1 FROM public.community_exclusions x WHERE x.user_id = _user);
  IF confirmed IS NULL THEN missing := array_append(missing, 'email'); END IF;
  IF nullif(btrim(coalesce(p.name, '')), '') IS NULL THEN missing := array_append(missing, 'name'); END IF;
  IF nullif(btrim(coalesce(p.country, '')), '') IS NULL THEN missing := array_append(missing, 'country'); END IF;
  IF p.terms_accepted_at IS NULL THEN missing := array_append(missing, 'terms'); END IF;
  k := public.founding_identity_key(p.email);
  IF k IS NOT NULL THEN
    SELECT m.user_id INTO twin FROM public.founding_members m JOIN public.profiles o ON o.user_id = m.user_id
    WHERE m.user_id <> _user AND public.founding_identity_key(o.email) = k LIMIT 1;
  END IF;
  RETURN jsonb_build_object('genuine', genuine, 'role', r, 'missing', to_jsonb(missing), 'duplicate_of', twin,
    'eligible', genuine AND r IS NOT NULL AND cardinality(missing) = 0 AND twin IS NULL,
    'qualified_at', greatest(confirmed, p.terms_accepted_at, p.created_at));
END $$;

CREATE FUNCTION public.founding_log(_user uuid, _action text, _from text, _to text, _reason text, _by uuid) RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path TO '' AS $$
  INSERT INTO public.founding_membership_audit (user_id, membership_code, action, previous_status, new_status, reason, performed_by)
  VALUES (_user, (SELECT m.membership_code FROM public.founding_members m WHERE m.user_id = _user), _action, _from, _to, nullif(left(btrim(coalesce(_reason, '')), 500), ''), _by)
$$;

-- The campaign completes by itself once every serial of both roles has been handed out.
CREATE OR REPLACE FUNCTION public.founding_close_if_full() RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path TO '' AS $$
  UPDATE public.founding_settings s SET completed_at = now(), updated_at = now()
  WHERE s.completed_at IS NULL
    AND (SELECT c.last_assigned_number FROM public.founding_membership_counters c WHERE c.role = 'client') >= s.client_cap
    AND (SELECT c.last_assigned_number FROM public.founding_membership_counters c WHERE c.role = 'worker') >= s.worker_cap
$$;

-- 6. Allocation: the only place a membership is created -------------------------------------------------------
-- The settings row lock queues awards, admin changes and the backfill one at a time; the role counter row is locked
-- as well and moves only inside the same transaction as the insert, so a failed award never consumes a number.
CREATE OR REPLACE FUNCTION public.try_award_founding(_user uuid) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE s public.founding_settings; c jsonb; r public.app_role; n integer;
BEGIN
  IF _user IS NULL THEN RETURN false; END IF;
  IF EXISTS (SELECT 1 FROM public.founding_members m WHERE m.user_id = _user)
    OR NOT EXISTS (SELECT 1 FROM public.founding_settings x WHERE x.enabled AND x.completed_at IS NULL) THEN RETURN false; END IF;
  SELECT * INTO s FROM public.founding_settings FOR UPDATE;
  IF NOT FOUND OR NOT s.enabled OR s.completed_at IS NOT NULL THEN RETURN false; END IF;
  IF EXISTS (SELECT 1 FROM public.founding_members m WHERE m.user_id = _user) THEN RETURN false; END IF;
  c := public.founding_check(_user);
  IF NOT (c->>'eligible')::boolean THEN RETURN false; END IF;
  r := (c->>'role')::public.app_role;
  SELECT k.last_assigned_number INTO n FROM public.founding_membership_counters k WHERE k.role = r FOR UPDATE;
  IF NOT FOUND OR n >= (CASE WHEN r = 'client' THEN s.client_cap ELSE s.worker_cap END) THEN RETURN false; END IF;
  n := n + 1;
  INSERT INTO public.founding_members (user_id, role, seat, qualified_at, welcome_requests) VALUES (_user, r, n, (c->>'qualified_at')::timestamptz, 1);
  UPDATE public.founding_membership_counters SET last_assigned_number = n, updated_at = now() WHERE role = r;
  PERFORM public.founding_log(_user, 'awarded', NULL, 'active', NULL, NULL);
  PERFORM public.founding_close_if_full();
  RETURN true;
END $$;

-- Reconciliation for missed events: everyone who qualifies and holds no membership, in the order they qualified.
CREATE OR REPLACE FUNCTION public.award_founding_backlog() RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE u uuid; n integer := 0;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.founding_settings x WHERE x.enabled AND x.completed_at IS NULL) THEN RETURN 0; END IF;
  FOR u IN SELECT p.user_id FROM public.profiles p JOIN auth.users a ON a.id = p.user_id
    WHERE a.email_confirmed_at IS NOT NULL AND p.terms_accepted_at IS NOT NULL AND p.banned_at IS NULL
      AND NOT EXISTS (SELECT 1 FROM public.founding_members m WHERE m.user_id = p.user_id)
      AND NOT EXISTS (SELECT 1 FROM public.community_exclusions x WHERE x.user_id = p.user_id)
    ORDER BY greatest(a.email_confirmed_at, p.terms_accepted_at, p.created_at), p.user_id
  LOOP
    BEGIN IF public.try_award_founding(u) THEN n := n + 1; END IF;
    EXCEPTION WHEN OTHERS THEN
      BEGIN PERFORM public.founding_log(u, 'award_failed', NULL, NULL, SQLERRM, NULL); EXCEPTION WHEN OTHERS THEN NULL; END;
    END;
  END LOOP;
  RETURN n;
END $$;

-- A failed evaluation never blocks the profile save; it is recorded and retried by the hourly reconciliation and the member's next visit.
CREATE OR REPLACE FUNCTION public.founding_on_profile() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
BEGIN
  BEGIN PERFORM public.try_award_founding(NEW.user_id);
  EXCEPTION WHEN OTHERS THEN
    BEGIN PERFORM public.founding_log(NEW.user_id, 'award_failed', NULL, NULL, SQLERRM, NULL); EXCEPTION WHEN OTHERS THEN NULL; END;
  END;
  RETURN NULL;
END $$;

-- 7. Account lifecycle: a banned or suspended account holds its membership; reinstating the account gives it back with the same number.
CREATE FUNCTION public.founding_follow_account() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE blocked boolean := NEW.banned_at IS NOT NULL OR coalesce(NEW.access_revoked, false);
BEGIN
  BEGIN
    IF blocked THEN
      UPDATE public.founding_members SET status = 'suspended', suspended_at = now(), account_hold = true, status_reason = 'Account banned or suspended' WHERE user_id = NEW.user_id AND status = 'active';
      IF FOUND THEN PERFORM public.founding_log(NEW.user_id, 'suspended', 'active', 'suspended', 'Account banned or suspended', NULL); END IF;
    ELSE
      UPDATE public.founding_members SET status = 'active', suspended_at = NULL, account_hold = false, status_reason = NULL WHERE user_id = NEW.user_id AND status = 'suspended' AND account_hold;
      IF FOUND THEN PERFORM public.founding_log(NEW.user_id, 'reinstated', 'suspended', 'active', 'Account reinstated', NULL); END IF;
    END IF;
  EXCEPTION WHEN OTHERS THEN NULL; -- never blocks the account change itself
  END;
  RETURN NULL;
END $$;
CREATE TRIGGER founding_follow_account AFTER UPDATE OF banned_at, access_revoked ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.founding_follow_account();

-- 8. Welcome email: asked for once per award (and once per staff resend); the request number is part of the delivery key.
CREATE FUNCTION public.founding_welcome_dispatch(_id uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE cfg public.push_config;
BEGIN
  BEGIN
    SELECT * INTO cfg FROM public.push_config LIMIT 1;
    IF NOT FOUND OR cfg.email_function_url IS NULL THEN RETURN; END IF;
    PERFORM net.http_post(url := cfg.email_function_url, body := jsonb_build_object('source', 'founding', 'id', _id),
      headers := jsonb_build_object('Content-Type', 'application/json', 'x-push-token', cfg.dispatch_token), timeout_milliseconds := 8000);
  EXCEPTION WHEN OTHERS THEN NULL; -- a delivery problem never undoes the award
  END;
END $$;
CREATE FUNCTION public.founding_welcome_on_award() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
BEGIN
  BEGIN PERFORM public.founding_welcome_dispatch(NEW.id); EXCEPTION WHEN OTHERS THEN NULL; END;
  RETURN NULL;
END $$;
CREATE TRIGGER founding_welcome_on_award AFTER INSERT ON public.founding_members FOR EACH ROW EXECUTE FUNCTION public.founding_welcome_on_award();

-- 9. Early access --------------------------------------------------------------------------------------------
CREATE FUNCTION public.feature_access_for(_user uuid, _key text) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO '' AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.feature_flags f JOIN public.profiles p ON p.user_id = _user
    WHERE f.feature_key = _key AND f.enabled AND f.audience <> 'disabled'
      AND (f.starts_at IS NULL OR f.starts_at <= now()) AND (f.ends_at IS NULL OR f.ends_at > now())
      AND p.banned_at IS NULL AND NOT coalesce(p.access_revoked, false)
      AND (NOT f.requires_pro OR p.plan = 'pro')
      AND CASE f.audience
        WHEN 'internal' THEN EXISTS (SELECT 1 FROM public.user_team_roles t WHERE t.user_id = _user)
        WHEN 'founding' THEN public.active_role(_user) = ANY (f.allowed_roles) AND EXISTS (SELECT 1 FROM public.founding_members m WHERE m.user_id = _user AND m.status = 'active')
        WHEN 'selected' THEN public.active_role(_user) = ANY (f.allowed_roles) AND _user = ANY (f.selected_users)
        WHEN 'everyone' THEN public.active_role(_user) = ANY (f.allowed_roles)
        ELSE false END)
$$;
-- The check every gated feature calls, in SQL or from the app. It answers for the signed-in member only.
CREATE FUNCTION public.has_feature_access(feature_key text) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO '' AS $$
  SELECT (SELECT auth.uid()) IS NOT NULL AND public.feature_access_for((SELECT auth.uid()), $1)
$$;

-- 10. Public totals: serials handed out, per role (never registered-account counts).
CREATE OR REPLACE FUNCTION public.community_stats() RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO '' AS $$
  WITH ok AS MATERIALIZED (
    SELECT p.user_id FROM public.profiles p JOIN auth.users u ON u.id = p.user_id
    WHERE u.email_confirmed_at IS NOT NULL AND p.banned_at IS NULL AND NOT coalesce(p.access_revoked, false)
      AND NOT EXISTS (SELECT 1 FROM public.user_team_roles s WHERE s.user_id = p.user_id)
      AND NOT EXISTS (SELECT 1 FROM public.community_exclusions x WHERE x.user_id = p.user_id)),
  f AS (SELECT coalesce(max(k.last_assigned_number) FILTER (WHERE k.role = 'client'), 0) AS c, coalesce(max(k.last_assigned_number) FILTER (WHERE k.role = 'worker'), 0) AS w FROM public.founding_membership_counters k)
  SELECT jsonb_build_object(
    'clients', (SELECT count(DISTINCT r.user_id)::int FROM public.user_roles r JOIN ok ON ok.user_id = r.user_id WHERE r.role = 'client'),
    'freelancers', (SELECT count(DISTINCT r.user_id)::int FROM public.user_roles r JOIN ok ON ok.user_id = r.user_id WHERE r.role = 'worker'),
    'projects', (SELECT count(*)::int FROM public.tasks t WHERE t.status::text = 'approved' AND t.paid_at IS NOT NULL AND t.locked_by IS NOT NULL AND t.locked_by <> t.client_id
      AND EXISTS (SELECT 1 FROM ok WHERE ok.user_id = t.client_id) AND EXISTS (SELECT 1 FROM ok WHERE ok.user_id = t.locked_by)),
    'campaign', jsonb_build_object('active', s.enabled AND s.completed_at IS NULL, 'client_cap', s.client_cap, 'worker_cap', s.worker_cap, 'client_awarded', least(f.c, s.client_cap), 'worker_awarded', least(f.w, s.worker_cap)))
  FROM public.founding_settings s, f
$$;

-- 11. The member's own membership ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.founding_status() RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE uid uuid := (SELECT auth.uid()); m public.founding_members; c jsonb; s public.founding_settings; r public.app_role; used integer; held boolean; shown boolean;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Sign in required'; END IF;
  BEGIN PERFORM public.try_award_founding(uid);
  EXCEPTION WHEN OTHERS THEN
    BEGIN PERFORM public.founding_log(uid, 'award_failed', NULL, NULL, SQLERRM, NULL); EXCEPTION WHEN OTHERS THEN NULL; END;
  END;
  SELECT * INTO m FROM public.founding_members WHERE user_id = uid;
  held := m.user_id IS NOT NULL; shown := held AND m.status <> 'revoked';
  SELECT * INTO s FROM public.founding_settings;
  c := public.founding_check(uid);
  r := coalesce(m.role, (c->>'role')::public.app_role);
  SELECT k.last_assigned_number INTO used FROM public.founding_membership_counters k WHERE k.role = r;
  RETURN jsonb_build_object('member', held AND m.status = 'active', 'role', r,
    'status', CASE WHEN held THEN m.status END,
    'code', CASE WHEN shown THEN m.membership_code END,
    'awarded_at', CASE WHEN shown THEN m.awarded_at END,
    'name', (SELECT p.name FROM public.profiles p WHERE p.user_id = uid),
    'celebrated', held AND m.celebrated_at IS NOT NULL,
    'notice_read', held AND m.notice_read_at IS NOT NULL, 'notice_cleared', held AND m.notice_cleared_at IS NOT NULL,
    'features', CASE WHEN held AND m.status = 'active' THEN (SELECT coalesce(jsonb_agg(jsonb_build_object('key', f.feature_key, 'name', f.feature_name, 'description', f.description) ORDER BY f.feature_name), '[]'::jsonb)
      FROM public.feature_flags f WHERE f.audience = 'founding' AND public.feature_access_for(uid, f.feature_key)) ELSE '[]'::jsonb END,
    'missing', coalesce(c->'missing', '[]'::jsonb), 'eligible', coalesce((c->>'eligible')::boolean, false),
    'role_full', r IS NOT NULL AND coalesce(used, 0) >= CASE WHEN r = 'client' THEN s.client_cap ELSE s.worker_cap END,
    'active', s.enabled AND s.completed_at IS NULL);
END $$;
-- Same call under the programme's own name: evaluates the signed-in member and returns the membership.
CREATE FUNCTION public.award_founding_membership_if_eligible() RETURNS jsonb LANGUAGE sql SECURITY DEFINER SET search_path TO '' AS $$ SELECT public.founding_status() $$;

-- The member's own one-time markers: the celebration and the "card is ready" notice.
CREATE FUNCTION public.mark_founding_seen(_what text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE uid uuid := (SELECT auth.uid());
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Sign in required'; END IF;
  IF _what = 'celebrated' THEN UPDATE public.founding_members SET celebrated_at = coalesce(celebrated_at, now()) WHERE user_id = uid;
  ELSIF _what = 'read' THEN UPDATE public.founding_members SET notice_read_at = coalesce(notice_read_at, now()) WHERE user_id = uid;
  ELSIF _what = 'cleared' THEN UPDATE public.founding_members SET notice_read_at = coalesce(notice_read_at, now()), notice_cleared_at = coalesce(notice_cleared_at, now()) WHERE user_id = uid;
  ELSE RAISE EXCEPTION 'Unknown marker'; END IF;
END $$;

-- 12. Staff tools (super-admins; every change needs a reason and is recorded) -------------------------------------
CREATE FUNCTION public.admin_set_founding_membership(_user uuid, _action text, _reason text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE uid uuid := (SELECT auth.uid()); why text := nullif(btrim(coalesce(_reason, '')), ''); m public.founding_members; c jsonb;
BEGIN
  IF NOT public.is_super_admin() THEN RAISE EXCEPTION 'Only super-admins can manage the founding-member campaign'; END IF;
  IF why IS NULL THEN RAISE EXCEPTION 'A reason is required'; END IF;
  IF _action IS NULL OR _action NOT IN ('suspend', 'reinstate', 'revoke') THEN RAISE EXCEPTION 'Unknown action'; END IF;
  PERFORM 1 FROM public.founding_settings FOR UPDATE;
  SELECT * INTO m FROM public.founding_members WHERE user_id = _user FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'This account has never held a founding membership'; END IF;
  IF _action = 'suspend' THEN
    IF m.status <> 'active' THEN RAISE EXCEPTION 'Only an active membership can be suspended'; END IF;
    UPDATE public.founding_members SET status = 'suspended', suspended_at = now(), account_hold = false, status_reason = why WHERE user_id = _user;
  ELSIF _action = 'revoke' THEN
    IF m.status = 'revoked' THEN RAISE EXCEPTION 'This membership is already removed'; END IF;
    UPDATE public.founding_members SET status = 'revoked', revoked_at = now(), revoked_by = uid, revoke_reason = why, status_reason = why, account_hold = false WHERE user_id = _user;
  ELSE
    IF m.status = 'active' THEN RAISE EXCEPTION 'This membership is already active'; END IF;
    c := public.founding_check(_user);
    IF NOT coalesce((c->>'genuine')::boolean, false) OR jsonb_array_length(coalesce(c->'missing', '[]'::jsonb)) > 0 THEN RAISE EXCEPTION 'This account does not currently qualify'; END IF;
    -- The same permanent number comes back; no new serial is consumed.
    UPDATE public.founding_members SET status = 'active', suspended_at = NULL, revoked_at = NULL, revoked_by = NULL, revoke_reason = NULL, status_reason = NULL, account_hold = false WHERE user_id = _user;
  END IF;
  PERFORM public.founding_log(_user, CASE _action WHEN 'suspend' THEN 'suspended' WHEN 'revoke' THEN 'revoked' ELSE 'reinstated' END, m.status,
    CASE _action WHEN 'suspend' THEN 'suspended' WHEN 'revoke' THEN 'revoked' ELSE 'active' END, why, uid);
  INSERT INTO public.admin_activity_log (admin_id, action_type, target_type, target_id, details)
  VALUES (uid, CASE _action WHEN 'suspend' THEN 'founding_member_suspended' WHEN 'revoke' THEN 'founding_member_removed' ELSE 'founding_member_restored' END, 'profile', _user,
    jsonb_build_object('membership', m.role, 'place', m.seat, 'membership_id', m.membership_code, 'reason', why));
END $$;
-- Earlier name, same rules.
CREATE OR REPLACE FUNCTION public.admin_review_founding_member(_user uuid, _restore boolean, _reason text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
BEGIN
  IF _restore IS NULL THEN RAISE EXCEPTION 'A reason is required'; END IF;
  PERFORM public.admin_set_founding_membership(_user, CASE WHEN _restore THEN 'reinstate' ELSE 'revoke' END, _reason);
END $$;

CREATE OR REPLACE FUNCTION public.admin_set_community_exclusion(_user uuid, _excluded boolean, _reason text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE uid uuid := (SELECT auth.uid()); why text := nullif(btrim(coalesce(_reason, '')), ''); was text;
BEGIN
  IF NOT public.is_super_admin() THEN RAISE EXCEPTION 'Only super-admins can manage the founding-member campaign'; END IF;
  IF _excluded IS NULL OR NOT EXISTS (SELECT 1 FROM public.profiles p WHERE p.user_id = _user) THEN RAISE EXCEPTION 'Account not found'; END IF;
  IF why IS NULL THEN RAISE EXCEPTION 'A reason is required'; END IF;
  PERFORM 1 FROM public.founding_settings FOR UPDATE;
  IF _excluded THEN
    INSERT INTO public.community_exclusions (user_id, reason, created_by) VALUES (_user, why, uid)
    ON CONFLICT (user_id) DO UPDATE SET reason = excluded.reason, created_by = excluded.created_by, created_at = now();
    SELECT m.status INTO was FROM public.founding_members m WHERE m.user_id = _user AND m.status <> 'revoked' FOR UPDATE;
    IF FOUND THEN
      UPDATE public.founding_members SET status = 'revoked', revoked_at = now(), revoked_by = uid, revoke_reason = 'Left out of community totals: ' || why,
        status_reason = 'Left out of community totals: ' || why, account_hold = false WHERE user_id = _user;
      PERFORM public.founding_log(_user, 'revoked', was, 'revoked', 'Left out of community totals: ' || why, uid);
    END IF;
  ELSE
    DELETE FROM public.community_exclusions WHERE user_id = _user;
    PERFORM public.try_award_founding(_user); -- only if they never held a membership; a removed one needs an explicit reinstatement
  END IF;
  INSERT INTO public.admin_activity_log (admin_id, action_type, target_type, target_id, details)
  VALUES (uid, 'community_exclusion_change', 'profile', _user, jsonb_build_object('left_out_of_totals', _excluded, 'reason', why));
END $$;

-- Pause, resume, complete or reopen. Allocations can be lowered but never raised above 500 or below the serials already used.
CREATE OR REPLACE FUNCTION public.admin_set_founding_campaign(_enabled boolean, _client_cap integer, _worker_cap integer, _completed boolean) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE uid uuid := (SELECT auth.uid()); o public.founding_settings; c integer; w integer; awarded integer := 0;
BEGIN
  IF NOT public.is_super_admin() THEN RAISE EXCEPTION 'Only super-admins can manage the founding-member campaign'; END IF;
  IF _enabled IS NULL OR _completed IS NULL OR _client_cap IS NULL OR _worker_cap IS NULL OR _client_cap < 0 OR _worker_cap < 0 THEN RAISE EXCEPTION 'Enter valid campaign settings'; END IF;
  IF _client_cap > 500 OR _worker_cap > 500 THEN RAISE EXCEPTION 'The programme is limited to 500 client and 500 freelancer memberships'; END IF;
  SELECT * INTO o FROM public.founding_settings FOR UPDATE;
  SELECT coalesce(max(k.last_assigned_number) FILTER (WHERE k.role = 'client'), 0), coalesce(max(k.last_assigned_number) FILTER (WHERE k.role = 'worker'), 0) INTO c, w FROM public.founding_membership_counters k;
  IF _client_cap < c OR _worker_cap < w THEN RAISE EXCEPTION 'An allocation cannot be lower than the memberships already awarded (% clients, % freelancers)', c, w; END IF;
  UPDATE public.founding_settings SET enabled = _enabled, client_cap = _client_cap, worker_cap = _worker_cap,
    completed_at = CASE WHEN _completed THEN coalesce(completed_at, now()) END, updated_at = now(), updated_by = uid;
  IF _enabled AND NOT _completed THEN awarded := public.award_founding_backlog(); PERFORM public.founding_close_if_full(); END IF;
  INSERT INTO public.admin_activity_log (admin_id, action_type, target_type, details)
  VALUES (uid, 'founding_campaign_change', 'founding_campaign', jsonb_build_object('campaign_on', _enabled, 'client_allocation', _client_cap, 'freelancer_allocation', _worker_cap,
    'marked_complete', _completed, 'previously_on', o.enabled, 'previous_client_allocation', o.client_cap, 'previous_freelancer_allocation', o.worker_cap,
    'previously_complete', o.completed_at IS NOT NULL, 'memberships_awarded_now', awarded));
END $$;

-- Who would receive a number if the reconciliation ran now, in order, with the number each would get. Changes nothing.
CREATE FUNCTION public.founding_backfill_plan() RETURNS TABLE (user_id uuid, role public.app_role, qualified_at timestamptz, proposed integer) LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO '' AS $$
  WITH e AS (
    SELECT p.user_id, public.founding_check(p.user_id) AS c FROM public.profiles p
    WHERE NOT EXISTS (SELECT 1 FROM public.founding_members m WHERE m.user_id = p.user_id)),
  q AS (SELECT e.user_id, (e.c->>'role')::public.app_role AS role, (e.c->>'qualified_at')::timestamptz AS qualified_at FROM e WHERE (e.c->>'eligible')::boolean)
  SELECT q.user_id, q.role, q.qualified_at,
    (SELECT k.last_assigned_number FROM public.founding_membership_counters k WHERE k.role = q.role)::int + (row_number() OVER (PARTITION BY q.role ORDER BY q.qualified_at, q.user_id))::int
  FROM q
$$;

CREATE OR REPLACE FUNCTION public.admin_founding_overview(_search text DEFAULT NULL) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO '' AS $$
DECLARE s public.founding_settings; q text := nullif(btrim(coalesce(_search, '')), ''); c integer; w integer; accounts jsonb;
BEGIN
  IF NOT public.is_super_admin() THEN RAISE EXCEPTION 'Only super-admins can manage the founding-member campaign'; END IF;
  SELECT * INTO s FROM public.founding_settings;
  SELECT coalesce(max(k.last_assigned_number) FILTER (WHERE k.role = 'client'), 0), coalesce(max(k.last_assigned_number) FILTER (WHERE k.role = 'worker'), 0) INTO c, w FROM public.founding_membership_counters k;
  SELECT coalesce(jsonb_agg(a.j ORDER BY a.created_at DESC, a.user_id), '[]'::jsonb) INTO accounts FROM (
    SELECT p.created_at, p.user_id, jsonb_build_object('user_id', p.user_id, 'name', p.name, 'email', p.email, 'joined_at', p.created_at,
      'roles', (SELECT coalesce(jsonb_agg(r.role ORDER BY r.created_at, r.role), '[]'::jsonb) FROM public.user_roles r WHERE r.user_id = p.user_id),
      'staff', EXISTS (SELECT 1 FROM public.user_team_roles t WHERE t.user_id = p.user_id),
      'banned', p.banned_at IS NOT NULL OR coalesce(p.access_revoked, false),
      'confirmed', EXISTS (SELECT 1 FROM auth.users u WHERE u.id = p.user_id AND u.email_confirmed_at IS NOT NULL),
      'excluded_reason', (SELECT x.reason FROM public.community_exclusions x WHERE x.user_id = p.user_id),
      'missing', public.founding_check(p.user_id)->'missing',
      -- Other accounts that look like the same mailbox, for staff review.
      'same_identity', (SELECT coalesce(jsonb_agg(jsonb_build_object('name', o.name, 'email', o.email) ORDER BY o.created_at), '[]'::jsonb) FROM public.profiles o
        WHERE o.user_id <> p.user_id AND public.founding_identity_key(o.email) = public.founding_identity_key(p.email)),
      'member', (SELECT jsonb_build_object('role', m.role, 'seat', m.seat, 'code', m.membership_code, 'status', m.status, 'awarded_at', m.awarded_at, 'revoked_at', m.revoked_at, 'revoke_reason', coalesce(m.status_reason, m.revoke_reason)) FROM public.founding_members m WHERE m.user_id = p.user_id)) AS j
    FROM public.profiles p
    WHERE q IS NULL OR p.name ILIKE '%' || q || '%' OR p.email ILIKE '%' || q || '%'
    ORDER BY p.created_at DESC, p.user_id LIMIT 100) a;
  RETURN jsonb_build_object('enabled', s.enabled, 'completed_at', s.completed_at, 'client_cap', s.client_cap, 'worker_cap', s.worker_cap,
    'client_awarded', c, 'worker_awarded', w, 'client_remaining', greatest(s.client_cap - c, 0), 'worker_remaining', greatest(s.worker_cap - w, 0),
    'active_count', (SELECT count(*) FROM public.founding_members WHERE status = 'active'),
    'suspended_count', (SELECT count(*) FROM public.founding_members WHERE status = 'suspended'),
    'revoked_count', (SELECT count(*) FROM public.founding_members WHERE status = 'revoked'),
    'pending_count', (SELECT count(*) FROM public.founding_backfill_plan()),
    'failed_count', (SELECT count(DISTINCT a.user_id) FROM public.founding_membership_audit a WHERE a.action = 'award_failed' AND NOT EXISTS (SELECT 1 FROM public.founding_members m WHERE m.user_id = a.user_id)),
    'recent', (SELECT coalesce(jsonb_agg(jsonb_build_object('code', r.membership_code, 'name', r.name, 'awarded_at', r.awarded_at) ORDER BY r.awarded_at DESC), '[]'::jsonb)
      FROM (SELECT m.membership_code, p.name, m.awarded_at FROM public.founding_members m LEFT JOIN public.profiles p ON p.user_id = m.user_id ORDER BY m.awarded_at DESC LIMIT 5) r),
    'excluded_count', (SELECT count(*) FROM public.community_exclusions), 'stats', public.community_stats(), 'accounts', accounts);
END $$;

-- The membership register: searchable, filtered and paged on the server.
CREATE FUNCTION public.admin_founding_memberships(_role text DEFAULT NULL, _status text DEFAULT NULL, _search text DEFAULT NULL, _from date DEFAULT NULL, _to date DEFAULT NULL, _page integer DEFAULT 0)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO '' AS $$
DECLARE q text := nullif(btrim(coalesce(_search, '')), ''); pg integer := greatest(coalesce(_page, 0), 0); total integer; list jsonb;
BEGIN
  IF NOT public.is_super_admin() THEN RAISE EXCEPTION 'Only super-admins can manage the founding-member campaign'; END IF;
  WITH f AS (
    SELECT m.*, p.name, p.email, p.country, p.created_at AS registered_at, p.user_id IS NULL AS account_deleted
    FROM public.founding_members m LEFT JOIN public.profiles p ON p.user_id = m.user_id
    WHERE (_role IS NULL OR m.role::text = _role) AND (_status IS NULL OR m.status = _status)
      AND (_from IS NULL OR m.awarded_at >= _from) AND (_to IS NULL OR m.awarded_at < _to + 1)
      AND (q IS NULL OR m.membership_code ILIKE '%' || q || '%' OR p.name ILIKE '%' || q || '%' OR p.email ILIKE '%' || q || '%' OR m.seat::text = ltrim(q, '0')))
  SELECT (SELECT count(*) FROM f), coalesce(jsonb_agg(x.j ORDER BY x.role, x.seat), '[]'::jsonb) INTO total, list FROM (
    SELECT f.role, f.seat, jsonb_build_object('user_id', f.user_id, 'code', f.membership_code, 'name', f.name, 'email', f.email, 'role', f.role, 'country', f.country,
      'registered_at', f.registered_at, 'qualified_at', f.qualified_at, 'awarded_at', f.awarded_at, 'status', f.status, 'reason', f.status_reason,
      'account_hold', f.account_hold, 'account_deleted', f.account_deleted, 'welcome_requests', f.welcome_requests,
      'profile_missing', CASE WHEN f.account_deleted THEN '[]'::jsonb ELSE public.founding_check(f.user_id)->'missing' END) AS j
    FROM f ORDER BY f.role, f.seat LIMIT 50 OFFSET pg * 50) x;
  RETURN jsonb_build_object('total', total, 'page', pg, 'memberships', list);
END $$;

CREATE FUNCTION public.admin_founding_audit(_user uuid) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO '' AS $$
BEGIN
  IF NOT public.is_super_admin() THEN RAISE EXCEPTION 'Only super-admins can manage the founding-member campaign'; END IF;
  RETURN (SELECT coalesce(jsonb_agg(jsonb_build_object('action', a.action, 'from', a.previous_status, 'to', a.new_status, 'reason', a.reason, 'at', a.created_at,
      'by', CASE WHEN a.performed_by IS NULL THEN 'System' ELSE coalesce((SELECT p.name FROM public.profiles p WHERE p.user_id = a.performed_by), 'Staff') END) ORDER BY a.created_at DESC, a.id DESC), '[]'::jsonb)
    FROM public.founding_membership_audit a WHERE a.user_id = _user);
END $$;

CREATE FUNCTION public.admin_resend_founding_welcome(_user uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE uid uuid := (SELECT auth.uid()); m public.founding_members;
BEGIN
  IF NOT public.is_super_admin() THEN RAISE EXCEPTION 'Only super-admins can manage the founding-member campaign'; END IF;
  SELECT * INTO m FROM public.founding_members WHERE user_id = _user FOR UPDATE;
  IF NOT FOUND OR m.status <> 'active' THEN RAISE EXCEPTION 'Only an active membership can be sent the welcome email'; END IF;
  UPDATE public.founding_members SET welcome_requests = welcome_requests + 1 WHERE user_id = _user;
  PERFORM public.founding_log(_user, 'welcome_email_resent', m.status, m.status, NULL, uid);
  PERFORM public.founding_welcome_dispatch(m.id);
END $$;

-- Existing-member backfill: a preview first, then an explicit confirmation. Both run under the same lock as live awards.
CREATE FUNCTION public.admin_founding_backfill_preview() RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO '' AS $$
DECLARE s public.founding_settings;
BEGIN
  IF NOT public.is_super_admin() THEN RAISE EXCEPTION 'Only super-admins can manage the founding-member campaign'; END IF;
  SELECT * INTO s FROM public.founding_settings;
  RETURN jsonb_build_object(
    'campaign_active', s.enabled AND s.completed_at IS NULL,
    'eligible', (SELECT coalesce(jsonb_agg(jsonb_build_object('user_id', b.user_id, 'name', p.name, 'email', p.email, 'role', b.role, 'qualified_at', b.qualified_at, 'registered_at', p.created_at,
        'place', b.proposed <= (CASE WHEN b.role = 'client' THEN s.client_cap ELSE s.worker_cap END),
        'proposed_code', CASE WHEN b.proposed <= (CASE WHEN b.role = 'client' THEN s.client_cap ELSE s.worker_cap END) THEN 'FFO-' || (CASE WHEN b.role = 'client' THEN 'C' ELSE 'F' END) || '-' || lpad(b.proposed::text, 4, '0') END)
        ORDER BY b.role, b.proposed), '[]'::jsonb)
      FROM public.founding_backfill_plan() b JOIN public.profiles p ON p.user_id = b.user_id),
    'excluded', (SELECT coalesce(jsonb_agg(e.j ORDER BY e.created_at), '[]'::jsonb) FROM (
      SELECT p.created_at, jsonb_build_object('name', p.name, 'email', p.email,
        'why', CASE WHEN x.user_id IS NOT NULL THEN 'Test account: ' || x.reason
          WHEN EXISTS (SELECT 1 FROM public.user_team_roles t WHERE t.user_id = p.user_id) THEN 'Staff account'
          WHEN p.banned_at IS NOT NULL OR coalesce(p.access_revoked, false) THEN 'Banned or suspended'
          WHEN k.c->>'duplicate_of' IS NOT NULL THEN 'Possible duplicate of an existing member'
          WHEN k.c->>'role' IS NULL THEN 'No Client or Freelancer role'
          ELSE 'Incomplete: ' || (SELECT string_agg(v, ', ') FROM jsonb_array_elements_text(k.c->'missing') v) END) AS j
      FROM public.profiles p LEFT JOIN public.community_exclusions x ON x.user_id = p.user_id
        CROSS JOIN LATERAL (SELECT public.founding_check(p.user_id) AS c) k
      WHERE NOT EXISTS (SELECT 1 FROM public.founding_members m WHERE m.user_id = p.user_id) AND NOT (k.c->>'eligible')::boolean
      ORDER BY p.created_at LIMIT 200) e),
    'existing', (SELECT count(*) FROM public.founding_members),
    'client_remaining', greatest(s.client_cap - (SELECT k.last_assigned_number FROM public.founding_membership_counters k WHERE k.role = 'client'), 0),
    'worker_remaining', greatest(s.worker_cap - (SELECT k.last_assigned_number FROM public.founding_membership_counters k WHERE k.role = 'worker'), 0));
END $$;

CREATE FUNCTION public.admin_run_founding_backfill() RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE uid uuid := (SELECT auth.uid()); n integer;
BEGIN
  IF NOT public.is_super_admin() THEN RAISE EXCEPTION 'Only super-admins can manage the founding-member campaign'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.founding_settings x WHERE x.enabled AND x.completed_at IS NULL) THEN RAISE EXCEPTION 'Resume the campaign before awarding memberships'; END IF;
  PERFORM 1 FROM public.founding_settings FOR UPDATE;
  n := public.award_founding_backlog();
  INSERT INTO public.admin_activity_log (admin_id, action_type, target_type, details) VALUES (uid, 'founding_backfill', 'founding_campaign', jsonb_build_object('memberships_awarded_now', n));
  RETURN n;
END $$;

-- Early access switches.
CREATE FUNCTION public.admin_feature_flags() RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO '' AS $$
BEGIN
  IF NOT public.is_super_admin() THEN RAISE EXCEPTION 'Only super-admins can manage early access'; END IF;
  RETURN (SELECT coalesce(jsonb_agg(jsonb_build_object('key', f.feature_key, 'name', f.feature_name, 'description', f.description, 'enabled', f.enabled, 'audience', f.audience,
      'roles', to_jsonb(f.allowed_roles), 'requires_pro', f.requires_pro, 'starts_at', f.starts_at, 'ends_at', f.ends_at, 'updated_at', f.updated_at,
      'selected', (SELECT coalesce(jsonb_agg(jsonb_build_object('user_id', p.user_id, 'name', p.name, 'email', p.email) ORDER BY p.name), '[]'::jsonb) FROM public.profiles p WHERE p.user_id = ANY (f.selected_users)))
    ORDER BY f.feature_name), '[]'::jsonb) FROM public.feature_flags f);
END $$;

CREATE FUNCTION public.admin_save_feature_flag(_key text, _name text, _description text, _enabled boolean, _audience text, _roles text[], _requires_pro boolean, _starts_at timestamptz, _ends_at timestamptz)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE uid uuid := (SELECT auth.uid()); k text := lower(btrim(coalesce(_key, ''))); roles public.app_role[];
BEGIN
  IF NOT public.is_super_admin() THEN RAISE EXCEPTION 'Only super-admins can manage early access'; END IF;
  IF k !~ '^[a-z][a-z0-9_]{2,59}$' THEN RAISE EXCEPTION 'The feature key needs 3 to 60 lower-case letters, numbers or underscores, starting with a letter'; END IF;
  IF nullif(btrim(coalesce(_name, '')), '') IS NULL THEN RAISE EXCEPTION 'Enter a feature name'; END IF;
  IF _audience IS NULL OR _audience NOT IN ('disabled', 'internal', 'founding', 'selected', 'everyone') THEN RAISE EXCEPTION 'Choose who the feature is for'; END IF;
  IF _starts_at IS NOT NULL AND _ends_at IS NOT NULL AND _ends_at <= _starts_at THEN RAISE EXCEPTION 'The end must be after the start'; END IF;
  SELECT coalesce(array_agg(DISTINCT r::public.app_role), '{}') INTO roles FROM unnest(coalesce(_roles, '{}'::text[])) r WHERE r IN ('client', 'worker');
  IF cardinality(roles) = 0 THEN RAISE EXCEPTION 'Choose at least one role'; END IF;
  INSERT INTO public.feature_flags (feature_key, feature_name, description, enabled, audience, allowed_roles, requires_pro, starts_at, ends_at, updated_by)
  VALUES (k, btrim(_name), left(btrim(coalesce(_description, '')), 500), coalesce(_enabled, false), _audience, roles, coalesce(_requires_pro, false), _starts_at, _ends_at, uid)
  ON CONFLICT (feature_key) DO UPDATE SET feature_name = excluded.feature_name, description = excluded.description, enabled = excluded.enabled, audience = excluded.audience,
    allowed_roles = excluded.allowed_roles, requires_pro = excluded.requires_pro, starts_at = excluded.starts_at, ends_at = excluded.ends_at, updated_at = now(), updated_by = uid;
  INSERT INTO public.admin_activity_log (admin_id, action_type, target_type, details)
  VALUES (uid, 'feature_flag_change', 'feature_flag', jsonb_build_object('feature', k, 'switched_on', coalesce(_enabled, false), 'audience', _audience, 'roles', to_jsonb(roles), 'needs_pro', coalesce(_requires_pro, false)));
END $$;

CREATE FUNCTION public.admin_set_feature_user(_key text, _email text, _add boolean) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE uid uuid := (SELECT auth.uid()); who uuid;
BEGIN
  IF NOT public.is_super_admin() THEN RAISE EXCEPTION 'Only super-admins can manage early access'; END IF;
  SELECT p.user_id INTO who FROM public.profiles p WHERE lower(p.email) = lower(btrim(coalesce(_email, ''))) LIMIT 1;
  IF who IS NULL THEN RAISE EXCEPTION 'No account uses that email address'; END IF;
  UPDATE public.feature_flags SET selected_users = CASE WHEN coalesce(_add, false) THEN array_append(array_remove(selected_users, who), who) ELSE array_remove(selected_users, who) END,
    updated_at = now(), updated_by = uid WHERE feature_key = _key;
  IF NOT FOUND THEN RAISE EXCEPTION 'Feature not found'; END IF;
  INSERT INTO public.admin_activity_log (admin_id, action_type, target_type, target_id, details)
  VALUES (uid, 'feature_flag_member_change', 'profile', who, jsonb_build_object('feature', _key, 'added', coalesce(_add, false)));
END $$;

-- 13. Permissions: visitors get the public totals only; members their own membership; everything else is staff or internal.
REVOKE ALL ON FUNCTION public.guard_founding_member(), public.guard_founding_counter(), public.guard_founding_audit(), public.founding_identity_key(text), public.founding_check(uuid),
  public.founding_log(uuid, text, text, text, text, uuid), public.founding_close_if_full(), public.try_award_founding(uuid), public.award_founding_backlog(), public.founding_on_profile(),
  public.founding_follow_account(), public.founding_welcome_dispatch(uuid), public.founding_welcome_on_award(), public.feature_access_for(uuid, text), public.has_feature_access(text),
  public.community_stats(), public.founding_status(), public.award_founding_membership_if_eligible(), public.mark_founding_seen(text), public.admin_set_founding_membership(uuid, text, text),
  public.admin_review_founding_member(uuid, boolean, text), public.admin_set_community_exclusion(uuid, boolean, text), public.admin_set_founding_campaign(boolean, integer, integer, boolean),
  public.founding_backfill_plan(), public.admin_founding_overview(text), public.admin_founding_memberships(text, text, text, date, date, integer), public.admin_founding_audit(uuid),
  public.admin_resend_founding_welcome(uuid), public.admin_founding_backfill_preview(), public.admin_run_founding_backfill(), public.admin_feature_flags(),
  public.admin_save_feature_flag(text, text, text, boolean, text, text[], boolean, timestamptz, timestamptz), public.admin_set_feature_user(text, text, boolean)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.community_stats() TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.has_feature_access(text), public.founding_status(), public.award_founding_membership_if_eligible(), public.mark_founding_seen(text),
  public.admin_set_founding_membership(uuid, text, text), public.admin_review_founding_member(uuid, boolean, text), public.admin_set_community_exclusion(uuid, boolean, text),
  public.admin_set_founding_campaign(boolean, integer, integer, boolean), public.admin_founding_overview(text), public.admin_founding_memberships(text, text, text, date, date, integer),
  public.admin_founding_audit(uuid), public.admin_resend_founding_welcome(uuid), public.admin_founding_backfill_preview(), public.admin_run_founding_backfill(), public.admin_feature_flags(),
  public.admin_save_feature_flag(text, text, text, boolean, text, text[], boolean, timestamptz, timestamptz), public.admin_set_feature_user(text, text, boolean) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.award_founding_backlog(), public.try_award_founding(uuid), public.feature_access_for(uuid, text) TO service_role;
REVOKE ALL ON public.founding_members FROM PUBLIC, anon, authenticated;
GRANT SELECT (user_id, role, awarded_at, revoked_at) ON public.founding_members TO authenticated;
