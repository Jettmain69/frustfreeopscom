-- Founding Members campaign and the public community totals on the homepage.
-- Totals are aggregates only; membership is awarded server-side, once per person, within per-role caps.

CREATE TABLE public.founding_settings (
  id boolean PRIMARY KEY DEFAULT true CHECK (id),
  enabled boolean NOT NULL DEFAULT true,
  client_cap integer NOT NULL DEFAULT 500 CHECK (client_cap >= 0),
  worker_cap integer NOT NULL DEFAULT 500 CHECK (worker_cap >= 0),
  completed_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid
);
GRANT ALL ON public.founding_settings TO service_role;
ALTER TABLE public.founding_settings ENABLE ROW LEVEL SECURITY; -- no policies: read and written only by the functions below
INSERT INTO public.founding_settings DEFAULT VALUES;

-- Accounts the team marks as test, demo or fraudulent: left out of every public total and of the campaign.
CREATE TABLE public.community_exclusions (
  user_id uuid PRIMARY KEY,
  reason text NOT NULL CHECK (btrim(reason) <> ''),
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.community_exclusions TO service_role;
ALTER TABLE public.community_exclusions ENABLE ROW LEVEL SECURITY; -- no policies: staff functions only

-- One row per person, ever. A removed badge keeps its row, so it can never be awarded a second time by itself.
CREATE TABLE public.founding_members (
  user_id uuid PRIMARY KEY,
  role public.app_role NOT NULL,
  seat integer NOT NULL CHECK (seat > 0),
  qualified_at timestamptz NOT NULL,
  awarded_at timestamptz NOT NULL DEFAULT now(),
  revoked_at timestamptz,
  revoked_by uuid,
  revoke_reason text,
  UNIQUE (role, seat)
);
CREATE INDEX founding_members_active_idx ON public.founding_members (role) WHERE revoked_at IS NULL;
REVOKE ALL ON public.founding_members, public.founding_settings, public.community_exclusions FROM PUBLIC, anon, authenticated;
GRANT SELECT (user_id, role, awarded_at, revoked_at) ON public.founding_members TO authenticated; -- never the review notes
GRANT ALL ON public.founding_members TO service_role;
ALTER TABLE public.founding_members ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Signed-in members can see current founding badges" ON public.founding_members FOR SELECT TO authenticated USING (revoked_at IS NULL);

-- The role a person registered with first: the only allocation they can ever draw from.
CREATE FUNCTION public.founding_role_for(_user uuid) RETURNS public.app_role LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO '' AS $$
  SELECT r.role FROM public.user_roles r WHERE r.user_id = _user ORDER BY r.created_at, r.role LIMIT 1
$$;

-- Qualification: a genuine account (not staff, banned, suspended or marked as test), a confirmed email,
-- the required profile (name, country, accepted Terms) and a Client or Worker role.
CREATE FUNCTION public.founding_check(_user uuid) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO '' AS $$
DECLARE p public.profiles; confirmed timestamptz; r public.app_role; missing text[] := '{}'; genuine boolean;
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
  RETURN jsonb_build_object('genuine', genuine, 'role', r, 'missing', to_jsonb(missing),
    'eligible', genuine AND r IS NOT NULL AND cardinality(missing) = 0,
    'qualified_at', greatest(confirmed, p.terms_accepted_at, p.created_at));
END $$;

CREATE FUNCTION public.founding_close_if_full() RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path TO '' AS $$
  UPDATE public.founding_settings s SET completed_at = now(), updated_at = now()
  WHERE s.completed_at IS NULL
    AND (SELECT count(*) FROM public.founding_members m WHERE m.role = 'client' AND m.revoked_at IS NULL) >= s.client_cap
    AND (SELECT count(*) FROM public.founding_members m WHERE m.role = 'worker' AND m.revoked_at IS NULL) >= s.worker_cap
$$;

-- The only place a membership is created. The settings row lock makes awards queue up one at a time,
-- so two people can never take the same last place and a cap can never be exceeded.
CREATE FUNCTION public.try_award_founding(_user uuid) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE s public.founding_settings; c jsonb; r public.app_role; cap integer; used integer;
BEGIN
  IF _user IS NULL THEN RETURN false; END IF;
  -- Cheap exits first, so finished campaigns and existing members never queue on the lock.
  IF EXISTS (SELECT 1 FROM public.founding_members m WHERE m.user_id = _user)
    OR NOT EXISTS (SELECT 1 FROM public.founding_settings x WHERE x.enabled AND x.completed_at IS NULL) THEN RETURN false; END IF;
  SELECT * INTO s FROM public.founding_settings FOR UPDATE;
  IF NOT FOUND OR NOT s.enabled OR s.completed_at IS NOT NULL THEN RETURN false; END IF;
  IF EXISTS (SELECT 1 FROM public.founding_members m WHERE m.user_id = _user) THEN RETURN false; END IF;
  c := public.founding_check(_user);
  IF NOT (c->>'eligible')::boolean THEN RETURN false; END IF;
  r := (c->>'role')::public.app_role;
  cap := CASE WHEN r = 'client' THEN s.client_cap ELSE s.worker_cap END;
  SELECT count(*) INTO used FROM public.founding_members m WHERE m.role = r AND m.revoked_at IS NULL;
  IF used >= cap THEN RETURN false; END IF;
  INSERT INTO public.founding_members (user_id, role, seat, qualified_at)
  VALUES (_user, r, (SELECT coalesce(max(m.seat), 0) + 1 FROM public.founding_members m WHERE m.role = r), (c->>'qualified_at')::timestamptz);
  PERFORM public.founding_close_if_full();
  RETURN true;
END $$;

-- Existing members who already qualify, in the order they qualified.
CREATE FUNCTION public.award_founding_backlog() RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE u uuid; n integer := 0;
BEGIN
  FOR u IN SELECT p.user_id FROM public.profiles p LEFT JOIN auth.users a ON a.id = p.user_id
    WHERE NOT EXISTS (SELECT 1 FROM public.founding_members m WHERE m.user_id = p.user_id)
    ORDER BY greatest(a.email_confirmed_at, p.terms_accepted_at, p.created_at), p.user_id
  LOOP IF public.try_award_founding(u) THEN n := n + 1; END IF; END LOOP;
  RETURN n;
END $$;

-- Qualifying happens when a profile is completed (accepting the Terms is the last step); it must never block that save.
CREATE FUNCTION public.founding_on_profile() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
BEGIN
  BEGIN PERFORM public.try_award_founding(NEW.user_id); EXCEPTION WHEN OTHERS THEN NULL; END;
  RETURN NULL;
END $$;
CREATE TRIGGER founding_on_profile AFTER INSERT OR UPDATE OF terms_accepted_at, country, name ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.founding_on_profile();

-- Public totals: numbers only, never an account, a profile or an amount.
CREATE FUNCTION public.community_stats() RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO '' AS $$
  WITH ok AS MATERIALIZED (
    SELECT p.user_id FROM public.profiles p JOIN auth.users u ON u.id = p.user_id
    WHERE u.email_confirmed_at IS NOT NULL AND p.banned_at IS NULL AND NOT coalesce(p.access_revoked, false)
      AND NOT EXISTS (SELECT 1 FROM public.user_team_roles s WHERE s.user_id = p.user_id)
      AND NOT EXISTS (SELECT 1 FROM public.community_exclusions x WHERE x.user_id = p.user_id)),
  f AS (SELECT count(*) FILTER (WHERE m.role = 'client')::int AS c, count(*) FILTER (WHERE m.role = 'worker')::int AS w FROM public.founding_members m WHERE m.revoked_at IS NULL)
  SELECT jsonb_build_object(
    'clients', (SELECT count(DISTINCT r.user_id)::int FROM public.user_roles r JOIN ok ON ok.user_id = r.user_id WHERE r.role = 'client'),
    'freelancers', (SELECT count(DISTINCT r.user_id)::int FROM public.user_roles r JOIN ok ON ok.user_id = r.user_id WHERE r.role = 'worker'),
    -- A project counts once it is approved and paid, with a genuine client and a different genuine worker.
    -- Milestones, cancelled, disputed and resolved tasks are not completions.
    'projects', (SELECT count(*)::int FROM public.tasks t WHERE t.status::text = 'approved' AND t.paid_at IS NOT NULL AND t.locked_by IS NOT NULL AND t.locked_by <> t.client_id
      AND EXISTS (SELECT 1 FROM ok WHERE ok.user_id = t.client_id) AND EXISTS (SELECT 1 FROM ok WHERE ok.user_id = t.locked_by)),
    'campaign', jsonb_build_object('active', s.enabled AND s.completed_at IS NULL, 'client_cap', s.client_cap, 'worker_cap', s.worker_cap, 'client_awarded', f.c, 'worker_awarded', f.w))
  FROM public.founding_settings s, f
$$;

-- The signed-in member's own standing. Also claims a place they already qualify for.
CREATE FUNCTION public.founding_status() RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE uid uuid := (SELECT auth.uid()); m public.founding_members; c jsonb; s public.founding_settings; r public.app_role; used integer;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Sign in required'; END IF;
  PERFORM public.try_award_founding(uid);
  SELECT * INTO m FROM public.founding_members WHERE user_id = uid;
  SELECT * INTO s FROM public.founding_settings;
  c := public.founding_check(uid);
  r := coalesce(m.role, (c->>'role')::public.app_role);
  SELECT count(*) INTO used FROM public.founding_members x WHERE x.role = r AND x.revoked_at IS NULL;
  RETURN jsonb_build_object('member', m.user_id IS NOT NULL AND m.revoked_at IS NULL, 'role', r,
    'awarded_at', CASE WHEN m.revoked_at IS NULL THEN m.awarded_at END,
    'missing', coalesce(c->'missing', '[]'::jsonb), 'eligible', coalesce((c->>'eligible')::boolean, false),
    'role_full', r IS NOT NULL AND used >= CASE WHEN r = 'client' THEN s.client_cap ELSE s.worker_cap END,
    'active', s.enabled AND s.completed_at IS NULL);
END $$;

-- Staff (super-admins): campaign settings, allocations and the accounts behind the totals.
CREATE FUNCTION public.admin_founding_overview(_search text DEFAULT NULL) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO '' AS $$
DECLARE s public.founding_settings; q text := nullif(btrim(coalesce(_search, '')), ''); c integer; w integer; accounts jsonb;
BEGIN
  IF NOT public.is_super_admin() THEN RAISE EXCEPTION 'Only super-admins can manage the founding-member campaign'; END IF;
  SELECT * INTO s FROM public.founding_settings;
  SELECT count(*) FILTER (WHERE role = 'client'), count(*) FILTER (WHERE role = 'worker') INTO c, w FROM public.founding_members WHERE revoked_at IS NULL;
  SELECT coalesce(jsonb_agg(a.j ORDER BY a.created_at DESC, a.user_id), '[]'::jsonb) INTO accounts FROM (
    SELECT p.created_at, p.user_id, jsonb_build_object('user_id', p.user_id, 'name', p.name, 'email', p.email, 'joined_at', p.created_at,
      'roles', (SELECT coalesce(jsonb_agg(r.role ORDER BY r.created_at, r.role), '[]'::jsonb) FROM public.user_roles r WHERE r.user_id = p.user_id),
      'staff', EXISTS (SELECT 1 FROM public.user_team_roles t WHERE t.user_id = p.user_id),
      'banned', p.banned_at IS NOT NULL OR coalesce(p.access_revoked, false),
      'confirmed', EXISTS (SELECT 1 FROM auth.users u WHERE u.id = p.user_id AND u.email_confirmed_at IS NOT NULL),
      'excluded_reason', (SELECT x.reason FROM public.community_exclusions x WHERE x.user_id = p.user_id),
      'missing', public.founding_check(p.user_id)->'missing',
      'member', (SELECT jsonb_build_object('role', m.role, 'seat', m.seat, 'awarded_at', m.awarded_at, 'revoked_at', m.revoked_at, 'revoke_reason', m.revoke_reason) FROM public.founding_members m WHERE m.user_id = p.user_id)) AS j
    FROM public.profiles p
    WHERE q IS NULL OR p.name ILIKE '%' || q || '%' OR p.email ILIKE '%' || q || '%'
    ORDER BY p.created_at DESC, p.user_id LIMIT 100) a;
  RETURN jsonb_build_object('enabled', s.enabled, 'completed_at', s.completed_at, 'client_cap', s.client_cap, 'worker_cap', s.worker_cap,
    'client_awarded', c, 'worker_awarded', w, 'client_remaining', greatest(s.client_cap - c, 0), 'worker_remaining', greatest(s.worker_cap - w, 0),
    'excluded_count', (SELECT count(*) FROM public.community_exclusions), 'stats', public.community_stats(), 'accounts', accounts);
END $$;

CREATE FUNCTION public.admin_set_founding_campaign(_enabled boolean, _client_cap integer, _worker_cap integer, _completed boolean) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE uid uuid := (SELECT auth.uid()); o public.founding_settings; c integer; w integer; awarded integer := 0;
BEGIN
  IF NOT public.is_super_admin() THEN RAISE EXCEPTION 'Only super-admins can manage the founding-member campaign'; END IF;
  IF _enabled IS NULL OR _completed IS NULL OR _client_cap IS NULL OR _worker_cap IS NULL OR _client_cap < 0 OR _worker_cap < 0 OR _client_cap > 100000 OR _worker_cap > 100000 THEN RAISE EXCEPTION 'Enter valid campaign settings'; END IF;
  SELECT * INTO o FROM public.founding_settings FOR UPDATE;
  SELECT count(*) FILTER (WHERE role = 'client'), count(*) FILTER (WHERE role = 'worker') INTO c, w FROM public.founding_members WHERE revoked_at IS NULL;
  IF _client_cap < c OR _worker_cap < w THEN RAISE EXCEPTION 'An allocation cannot be lower than the memberships already awarded (% clients, % freelancers)', c, w; END IF;
  UPDATE public.founding_settings SET enabled = _enabled, client_cap = _client_cap, worker_cap = _worker_cap,
    completed_at = CASE WHEN _completed THEN coalesce(completed_at, now()) END, updated_at = now(), updated_by = uid;
  IF _enabled AND NOT _completed THEN awarded := public.award_founding_backlog(); PERFORM public.founding_close_if_full(); END IF;
  INSERT INTO public.admin_activity_log (admin_id, action_type, target_type, details)
  VALUES (uid, 'founding_campaign_change', 'founding_campaign', jsonb_build_object('campaign_on', _enabled, 'client_allocation', _client_cap, 'freelancer_allocation', _worker_cap,
    'marked_complete', _completed, 'previously_on', o.enabled, 'previous_client_allocation', o.client_cap, 'previous_freelancer_allocation', o.worker_cap,
    'previously_complete', o.completed_at IS NOT NULL, 'memberships_awarded_now', awarded));
END $$;

-- Marks an account as test/demo/fraudulent (or counts it again). Marking also removes its badge.
CREATE FUNCTION public.admin_set_community_exclusion(_user uuid, _excluded boolean, _reason text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE uid uuid := (SELECT auth.uid()); why text := nullif(btrim(coalesce(_reason, '')), '');
BEGIN
  IF NOT public.is_super_admin() THEN RAISE EXCEPTION 'Only super-admins can manage the founding-member campaign'; END IF;
  IF _excluded IS NULL OR NOT EXISTS (SELECT 1 FROM public.profiles p WHERE p.user_id = _user) THEN RAISE EXCEPTION 'Account not found'; END IF;
  IF why IS NULL THEN RAISE EXCEPTION 'A reason is required'; END IF;
  PERFORM 1 FROM public.founding_settings FOR UPDATE;
  IF _excluded THEN
    INSERT INTO public.community_exclusions (user_id, reason, created_by) VALUES (_user, why, uid)
    ON CONFLICT (user_id) DO UPDATE SET reason = excluded.reason, created_by = excluded.created_by, created_at = now();
    UPDATE public.founding_members SET revoked_at = now(), revoked_by = uid, revoke_reason = 'Left out of community totals: ' || why WHERE user_id = _user AND revoked_at IS NULL;
  ELSE
    DELETE FROM public.community_exclusions WHERE user_id = _user;
    PERFORM public.try_award_founding(_user); -- only if they never held a membership; a removed badge needs an explicit restore
  END IF;
  INSERT INTO public.admin_activity_log (admin_id, action_type, target_type, target_id, details)
  VALUES (uid, 'community_exclusion_change', 'profile', _user, jsonb_build_object('left_out_of_totals', _excluded, 'reason', why));
END $$;

-- Manual badge review: remove an incorrect or fraudulent membership, or give a removed one back (within the cap).
CREATE FUNCTION public.admin_review_founding_member(_user uuid, _restore boolean, _reason text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE uid uuid := (SELECT auth.uid()); why text := nullif(btrim(coalesce(_reason, '')), ''); m public.founding_members; s public.founding_settings; used integer;
BEGIN
  IF NOT public.is_super_admin() THEN RAISE EXCEPTION 'Only super-admins can manage the founding-member campaign'; END IF;
  IF _restore IS NULL OR why IS NULL THEN RAISE EXCEPTION 'A reason is required'; END IF;
  SELECT * INTO s FROM public.founding_settings FOR UPDATE;
  SELECT * INTO m FROM public.founding_members WHERE user_id = _user FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'This account has never held a founding membership'; END IF;
  IF _restore THEN
    IF m.revoked_at IS NULL THEN RAISE EXCEPTION 'This membership is already active'; END IF;
    IF NOT coalesce((public.founding_check(_user)->>'eligible')::boolean, false) THEN RAISE EXCEPTION 'This account does not currently qualify'; END IF;
    SELECT count(*) INTO used FROM public.founding_members x WHERE x.role = m.role AND x.revoked_at IS NULL;
    IF used >= (CASE WHEN m.role = 'client' THEN s.client_cap ELSE s.worker_cap END) THEN RAISE EXCEPTION 'That allocation is full'; END IF;
    UPDATE public.founding_members SET revoked_at = NULL, revoked_by = NULL, revoke_reason = NULL WHERE user_id = _user;
    PERFORM public.founding_close_if_full();
  ELSE
    IF m.revoked_at IS NOT NULL THEN RAISE EXCEPTION 'This membership is already removed'; END IF;
    UPDATE public.founding_members SET revoked_at = now(), revoked_by = uid, revoke_reason = why WHERE user_id = _user;
  END IF;
  INSERT INTO public.admin_activity_log (admin_id, action_type, target_type, target_id, details)
  VALUES (uid, CASE WHEN _restore THEN 'founding_member_restored' ELSE 'founding_member_removed' END, 'profile', _user, jsonb_build_object('membership', m.role, 'place', m.seat, 'reason', why));
END $$;

-- Doorbell for the homepage totals: a data-free ring on the shared 'community' topic.
CREATE FUNCTION public.ring_community() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
BEGIN
  BEGIN PERFORM realtime.send('{}'::jsonb, 'ring', 'community', true);
  EXCEPTION WHEN OTHERS THEN NULL; -- a missed ring must never undo the change that caused it
  END;
  RETURN NULL;
END $$;
CREATE TRIGGER ring_community AFTER INSERT OR DELETE ON public.user_roles FOR EACH STATEMENT EXECUTE FUNCTION public.ring_community();
CREATE TRIGGER ring_community AFTER INSERT OR DELETE ON public.user_team_roles FOR EACH STATEMENT EXECUTE FUNCTION public.ring_community();
CREATE TRIGGER ring_community AFTER INSERT OR UPDATE ON public.founding_members FOR EACH STATEMENT EXECUTE FUNCTION public.ring_community();
CREATE TRIGGER ring_community AFTER INSERT OR UPDATE OR DELETE ON public.community_exclusions FOR EACH STATEMENT EXECUTE FUNCTION public.ring_community();
CREATE TRIGGER ring_community AFTER UPDATE ON public.founding_settings FOR EACH STATEMENT EXECUTE FUNCTION public.ring_community();
CREATE TRIGGER ring_community AFTER UPDATE OF banned_at, access_revoked ON public.profiles FOR EACH STATEMENT EXECUTE FUNCTION public.ring_community();
CREATE TRIGGER ring_community AFTER UPDATE OF status ON public.tasks FOR EACH ROW
  WHEN ((OLD.status::text = 'approved') IS DISTINCT FROM (NEW.status::text = 'approved')) EXECUTE FUNCTION public.ring_community();

-- Visitors may listen to that one topic; nobody may send on it.
DO $$ BEGIN
  IF to_regclass('realtime.messages') IS NOT NULL THEN
    EXECUTE $p$CREATE POLICY "Anyone can hear the community totals bell" ON realtime.messages FOR SELECT TO anon, authenticated USING (realtime.topic() = 'community')$p$;
  END IF;
END $$;

REVOKE ALL ON FUNCTION public.founding_role_for(uuid), public.founding_check(uuid), public.founding_close_if_full(), public.try_award_founding(uuid), public.award_founding_backlog(),
  public.founding_on_profile(), public.ring_community(), public.community_stats(), public.founding_status(), public.admin_founding_overview(text),
  public.admin_set_founding_campaign(boolean, integer, integer, boolean), public.admin_set_community_exclusion(uuid, boolean, text), public.admin_review_founding_member(uuid, boolean, text)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.community_stats() TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.founding_status(), public.admin_founding_overview(text), public.admin_set_founding_campaign(boolean, integer, integer, boolean),
  public.admin_set_community_exclusion(uuid, boolean, text), public.admin_review_founding_member(uuid, boolean, text) TO authenticated, service_role;
