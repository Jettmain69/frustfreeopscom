-- Public Connecting: a separate, allowlisted read path for visitors without an account.
-- Nothing here widens a table policy; anonymous visitors reach data only through the functions below.

DROP POLICY IF EXISTS "Signed-in members can read platform flags" ON public.platform_config;
CREATE POLICY "Signed-in members can read platform flags" ON public.platform_config FOR SELECT TO authenticated
  USING ((SELECT auth.uid()) IS NOT NULL AND key = ANY (ARRAY['high_value_tasks_enabled','dto_waitlist_open','connecting_enabled','connecting_effects_enabled','connecting_maintenance','public_connecting_enabled']));

CREATE OR REPLACE FUNCTION public.admin_set_connecting_flag(_key text, _enabled boolean)
 RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $function$
BEGIN
  IF NOT public.is_super_admin() THEN RAISE EXCEPTION 'Only super-admins can change Connecting settings'; END IF;
  IF _key NOT IN ('connecting_enabled','connecting_effects_enabled','connecting_maintenance','public_connecting_enabled') OR _enabled IS NULL THEN RAISE EXCEPTION 'Unknown Connecting setting'; END IF;
  INSERT INTO public.platform_config(key, enabled, updated_at, updated_by) VALUES (_key, _enabled, now(), (SELECT auth.uid()))
  ON CONFLICT (key) DO UPDATE SET enabled = excluded.enabled, updated_at = now(), updated_by = excluded.updated_by;
END $function$;

-- Removes contact details from text shown to visitors: emails, links, phone numbers and @handles.
CREATE OR REPLACE FUNCTION public.public_text(_t text, _max integer)
 RETURNS text LANGUAGE sql IMMUTABLE SET search_path TO '' AS $function$
  SELECT CASE WHEN length(x.s) > _max THEN rtrim(left(x.s, _max - 1)) || '…' ELSE x.s END FROM (
    SELECT btrim(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(coalesce(_t, ''),
      '[[:alnum:]._%+-]+@[[:alnum:].-]+\.[[:alpha:]]{2,}', '[removed]', 'g'),
      '(https?://|www\.)[^[:space:]]+', '[removed]', 'gi'),
      '[[:alnum:]-]+\.(com|net|org|io|co|me|app|dev|in|uk)(/[^[:space:]]*)?', '[removed]', 'gi'),
      '\+?[0-9][0-9 ().-]{7,}[0-9]', '[removed]', 'g'),
      '(^|[[:space:]])@[[:alnum:]_.]{3,}', '\1[removed]', 'g'),
      '[[:space:]]+', ' ', 'g')) AS s) x
$function$;

-- A client's explicit choice to show one open task to visitors. The public id is not the task's own id.
CREATE TABLE public.public_task_listings (
  task_id uuid PRIMARY KEY REFERENCES public.tasks(id),
  public_id uuid NOT NULL UNIQUE DEFAULT gen_random_uuid(),
  listed boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.public_task_listings TO service_role;
ALTER TABLE public.public_task_listings ENABLE ROW LEVEL SECURITY;

-- One rule for "may a visitor see this task": shared by the public list and by the return journey after sign-up.
CREATE OR REPLACE FUNCTION public.task_is_public(_task_id uuid)
 RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO '' AS $function$
  SELECT public.feature_enabled('public_connecting_enabled') AND EXISTS (
    SELECT 1 FROM public.tasks t JOIN public.public_task_listings l ON l.task_id = t.id AND l.listed
      JOIN public.profiles p ON p.user_id = t.client_id
    WHERE t.id = _task_id AND t.status = 'open' AND t.taken_down_at IS NULL AND t.preferred_worker_id IS NULL
      AND (t.deadline IS NULL OR t.deadline > now())
      AND (public.task_post_expires_at(t.pricing_type, t.urgent, t.deadline, t.created_at) IS NULL OR public.task_post_expires_at(t.pricing_type, t.urgent, t.deadline, t.created_at) > now())
      AND NOT coalesce(p.access_revoked, false) AND p.banned_at IS NULL)
$function$;

-- Everything a visitor's globe may show. Explicit field list: no names, ids, states, cities, payments or messages.
CREATE OR REPLACE FUNCTION public.public_explore()
 RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO '' AS $function$
DECLARE tasks jsonb; done integer; listed integer; countries integer;
BEGIN
  IF NOT public.feature_enabled('public_connecting_enabled') THEN RETURN jsonb_build_object('enabled', false, 'tasks', '[]'::jsonb, 'stats', '{}'::jsonb); END IF;
  SELECT coalesce(jsonb_agg(x.j ORDER BY x.created_at DESC, x.pid), '[]'::jsonb), count(*)::int INTO tasks, listed FROM (
    SELECT t.created_at, l.public_id AS pid, jsonb_build_object('id', l.public_id, 'title', public.public_text(t.title, 90), 'preview', public.public_text(t.description, 220),
      'category', t.category, 'budget', CASE WHEN t.pricing_type = 'hourly' THEN t.hourly_rate ELSE coalesce(t.approved_price, t.price) END, 'currency', 'USD',
      'pricing_type', CASE WHEN t.pricing_type = 'hourly' THEN 'hourly' ELSE 'fixed' END, 'country', upper(nullif(btrim(p.country), '')), 'deadline', t.deadline, 'status', 'open') AS j
    FROM public.public_task_listings l JOIN public.tasks t ON t.id = l.task_id JOIN public.profiles p ON p.user_id = t.client_id
    WHERE l.listed AND public.task_is_public(t.id)
    ORDER BY t.created_at DESC LIMIT 300) x;
  SELECT count(*)::int INTO done FROM public.tasks t WHERE t.status = 'approved';
  SELECT count(DISTINCT c.code)::int INTO countries FROM public.tasks t
    CROSS JOIN LATERAL (SELECT upper(nullif(btrim(p.country), '')) AS code FROM public.profiles p WHERE p.user_id IN (t.client_id, t.locked_by)) c
    WHERE t.status = 'approved' AND c.code IS NOT NULL;
  -- Totals stay hidden until they are large enough to be meaningful and to single nobody out.
  RETURN jsonb_build_object('enabled', true, 'tasks', tasks, 'stats', jsonb_strip_nulls(jsonb_build_object(
    'completed', CASE WHEN done >= 10 THEN done END, 'countries', CASE WHEN countries >= 5 THEN countries END, 'open', CASE WHEN listed >= 5 THEN listed END)));
END $function$;

-- After sign-in: turns the public id back into the task, only if it is still public and not the caller's own.
CREATE OR REPLACE FUNCTION public.resolve_public_task(_public_id uuid)
 RETURNS uuid LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO '' AS $function$
DECLARE uid uuid := (SELECT auth.uid()); found uuid;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Sign in required'; END IF;
  SELECT t.id INTO found FROM public.public_task_listings l JOIN public.tasks t ON t.id = l.task_id
  WHERE l.public_id = _public_id AND t.client_id <> uid AND public.task_is_public(t.id);
  RETURN found;
END $function$;

CREATE OR REPLACE FUNCTION public.set_task_public_listing(_task_id uuid, _listed boolean)
 RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $function$
DECLARE uid uuid := (SELECT auth.uid()); t public.tasks; pid uuid;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Sign in required'; END IF;
  IF _listed IS NULL THEN RAISE EXCEPTION 'Choose whether to share this task'; END IF;
  SELECT * INTO t FROM public.tasks WHERE id = _task_id AND client_id = uid;
  IF NOT FOUND THEN RAISE EXCEPTION 'Task not found'; END IF;
  IF _listed AND (t.status <> 'open' OR t.taken_down_at IS NOT NULL OR t.preferred_worker_id IS NOT NULL) THEN RAISE EXCEPTION 'Only an open task can be shared publicly'; END IF;
  INSERT INTO public.public_task_listings(task_id, listed) VALUES (_task_id, _listed)
  ON CONFLICT (task_id) DO UPDATE SET listed = excluded.listed, updated_at = now() RETURNING public_id INTO pid;
  RETURN jsonb_build_object('listed', _listed, 'public_id', pid);
END $function$;

CREATE OR REPLACE FUNCTION public.task_public_listing(_task_id uuid)
 RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO '' AS $function$
  SELECT coalesce((SELECT jsonb_build_object('listed', l.listed, 'public_id', l.public_id) FROM public.public_task_listings l JOIN public.tasks t ON t.id = l.task_id
    WHERE l.task_id = _task_id AND t.client_id = (SELECT auth.uid())), jsonb_build_object('listed', false, 'public_id', NULL))
$function$;

-- A member's optional public achievement card for one completed project: category and countries only.
CREATE TABLE public.journey_shares (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  task_id uuid NOT NULL REFERENCES public.tasks(id),
  category text NOT NULL,
  worker_country text,
  client_country text,
  created_at timestamptz NOT NULL DEFAULT now(),
  revoked_at timestamptz
);
CREATE UNIQUE INDEX journey_shares_active_idx ON public.journey_shares (user_id, task_id) WHERE revoked_at IS NULL;
CREATE INDEX journey_shares_task_idx ON public.journey_shares (task_id);
GRANT ALL ON public.journey_shares TO service_role;
ALTER TABLE public.journey_shares ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.create_journey_share(_task_id uuid)
 RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $function$
DECLARE uid uuid := (SELECT auth.uid()); t public.tasks; sid uuid;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Sign in required'; END IF;
  SELECT * INTO t FROM public.tasks WHERE id = _task_id AND status = 'approved' AND uid IN (client_id, locked_by);
  IF NOT FOUND THEN RAISE EXCEPTION 'Only a completed project of your own can be shared'; END IF;
  SELECT s.id INTO sid FROM public.journey_shares s WHERE s.user_id = uid AND s.task_id = _task_id AND s.revoked_at IS NULL;
  IF sid IS NOT NULL THEN RETURN sid; END IF;
  INSERT INTO public.journey_shares(user_id, task_id, category, worker_country, client_country)
  VALUES (uid, _task_id, t.category,
    (SELECT upper(nullif(btrim(p.country), '')) FROM public.profiles p WHERE p.user_id = t.locked_by),
    (SELECT upper(nullif(btrim(p.country), '')) FROM public.profiles p WHERE p.user_id = t.client_id))
  RETURNING id INTO sid;
  RETURN sid;
END $function$;

CREATE OR REPLACE FUNCTION public.revoke_journey_share(_id uuid)
 RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $function$
BEGIN
  UPDATE public.journey_shares SET revoked_at = now() WHERE id = _id AND user_id = (SELECT auth.uid()) AND revoked_at IS NULL;
  IF NOT FOUND THEN RAISE EXCEPTION 'Shared journey not found'; END IF;
END $function$;

CREATE OR REPLACE FUNCTION public.my_journey_share(_task_id uuid)
 RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO '' AS $function$
  SELECT s.id FROM public.journey_shares s WHERE s.task_id = _task_id AND s.user_id = (SELECT auth.uid()) AND s.revoked_at IS NULL
$function$;

CREATE OR REPLACE FUNCTION public.public_journey(_id uuid)
 RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO '' AS $function$
  SELECT jsonb_build_object('category', s.category, 'worker_country', s.worker_country, 'client_country', s.client_country, 'status', 'completed')
  FROM public.journey_shares s WHERE s.id = _id AND s.revoked_at IS NULL AND public.feature_enabled('public_connecting_enabled')
$function$;

-- First-party registration funnel: event name, a random visitor number, role and campaign labels. No personal data.
CREATE TABLE public.funnel_events (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name text NOT NULL,
  visitor uuid NOT NULL,
  role text,
  source text,
  campaign text,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (visitor, name)
);
CREATE INDEX funnel_events_created_idx ON public.funnel_events (created_at);
GRANT ALL ON public.funnel_events TO service_role;
ALTER TABLE public.funnel_events ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.track_funnel_event(_name text, _visitor uuid, _role text DEFAULT NULL, _source text DEFAULT NULL, _campaign text DEFAULT NULL)
 RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $function$
BEGIN
  IF _visitor IS NULL OR _name IS NULL OR _name NOT IN ('homepage_view','globe_loaded','globe_interaction','country_selected','task_preview_opened','sample_journey_started',
    'sample_journey_completed','post_task_cta_clicked','find_work_cta_clicked','interest_cta_clicked','registration_started') THEN RETURN; END IF;
  -- One row per visitor and event, so a repeat never counts twice.
  INSERT INTO public.funnel_events(name, visitor, role, source, campaign)
  VALUES (_name, _visitor, CASE WHEN _role IN ('client','worker') THEN _role END,
    CASE WHEN lower(_source) ~ '^[a-z0-9_.-]{1,40}$' THEN lower(_source) END, CASE WHEN lower(_campaign) ~ '^[a-z0-9_.-]{1,40}$' THEN lower(_campaign) END)
  ON CONFLICT (visitor, name) DO NOTHING;
END $function$;

-- Totals only, for staff. Account milestones are counted from the real records, never from browser events.
CREATE OR REPLACE FUNCTION public.admin_funnel_report(_days integer DEFAULT 30)
 RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO '' AS $function$
DECLARE since timestamptz := now() - make_interval(days => least(greatest(coalesce(_days, 30), 1), 365)); events jsonb; sources jsonb; accounts jsonb;
BEGIN
  IF NOT public.is_admin() THEN RAISE EXCEPTION 'Staff only'; END IF;
  SELECT coalesce(jsonb_agg(jsonb_build_object('name', e.name, 'role', e.role, 'count', e.n) ORDER BY e.name, e.role), '[]'::jsonb) INTO events
  FROM (SELECT name, role, count(*)::int AS n FROM public.funnel_events WHERE created_at >= since GROUP BY 1, 2) e;
  SELECT coalesce(jsonb_agg(jsonb_build_object('source', s.source, 'campaign', s.campaign, 'visitors', s.n) ORDER BY s.n DESC), '[]'::jsonb) INTO sources
  FROM (SELECT source, campaign, count(DISTINCT visitor)::int AS n FROM public.funnel_events WHERE created_at >= since AND source IS NOT NULL GROUP BY 1, 2 ORDER BY 3 DESC LIMIT 20) s;
  SELECT jsonb_object_agg(r.role, jsonb_build_object(
    'registration_completed', (SELECT count(*) FROM public.profiles p JOIN public.user_roles ur ON ur.user_id = p.user_id WHERE ur.role = r.role AND p.created_at >= since),
    'email_verified', (SELECT count(*) FROM public.profiles p JOIN public.user_roles ur ON ur.user_id = p.user_id JOIN auth.users u ON u.id = p.user_id WHERE ur.role = r.role AND p.created_at >= since AND u.email_confirmed_at IS NOT NULL),
    'payout_setup_completed', CASE WHEN r.role = 'worker' THEN (SELECT count(*) FROM public.profiles p WHERE p.whop_verified_at >= since) END,
    'first_interest_submitted', CASE WHEN r.role = 'worker' THEN (SELECT count(*) FROM (SELECT min(n.started_at) AS first_at FROM public.task_negotiations n GROUP BY n.worker_id) f WHERE f.first_at >= since) END,
    'first_task_published', CASE WHEN r.role = 'client' THEN (SELECT count(*) FROM (SELECT min(t.created_at) AS first_at FROM public.tasks t GROUP BY t.client_id) f WHERE f.first_at >= since) END,
    'first_project_completed', CASE WHEN r.role = 'worker'
      THEN (SELECT count(*) FROM (SELECT min(e.created_at) AS first_at FROM public.earnings_ledger e GROUP BY e.worker_id) f WHERE f.first_at >= since)
      ELSE (SELECT count(*) FROM (SELECT min(e.created_at) AS first_at FROM public.earnings_ledger e JOIN public.tasks t ON t.id = e.task_id GROUP BY t.client_id) f WHERE f.first_at >= since) END))
  INTO accounts FROM (VALUES ('client'::public.app_role), ('worker'::public.app_role)) r(role);
  RETURN jsonb_build_object('days', least(greatest(coalesce(_days, 30), 1), 365), 'events', events, 'sources', sources, 'accounts', accounts);
END $function$;

REVOKE ALL ON FUNCTION public.public_text(text, integer), public.task_is_public(uuid), public.public_explore(), public.resolve_public_task(uuid), public.set_task_public_listing(uuid, boolean),
  public.task_public_listing(uuid), public.create_journey_share(uuid), public.revoke_journey_share(uuid), public.my_journey_share(uuid), public.public_journey(uuid),
  public.track_funnel_event(text, uuid, text, text, text), public.admin_funnel_report(integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.public_explore(), public.public_journey(uuid), public.track_funnel_event(text, uuid, text, text, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.resolve_public_task(uuid), public.set_task_public_listing(uuid, boolean), public.task_public_listing(uuid), public.create_journey_share(uuid),
  public.revoke_journey_share(uuid), public.my_journey_share(uuid), public.admin_funnel_report(integer) TO authenticated;

-- New standard fixed-price posts are public by default; the client can opt out on the posting form.
ALTER TABLE public.pending_task_posts ADD COLUMN public_preview boolean NOT NULL DEFAULT true;

CREATE OR REPLACE FUNCTION public.set_post_public_preview(_post_id uuid, _on boolean)
 RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $function$
BEGIN
  IF _on IS NULL THEN RAISE EXCEPTION 'Choose whether to show a public preview'; END IF;
  UPDATE public.pending_task_posts SET public_preview = _on WHERE id = _post_id AND client_id = (SELECT auth.uid()) AND task_id IS NULL;
  IF NOT FOUND THEN RAISE EXCEPTION 'Task post not found'; END IF;
END $function$;

-- When the paid post becomes a task, its choice becomes the task's listing. Invitation-only, re-opened and quoted
-- posts are never listed. A problem here must never stop a paid task from going live.
CREATE OR REPLACE FUNCTION public.list_paid_post_publicly()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $function$
BEGIN
  IF NEW.task_id IS NOT NULL AND OLD.task_id IS NULL AND NEW.reopen_request_id IS NULL AND NEW.quote_offer_id IS NULL AND NEW.preferred_worker_id IS NULL THEN
    BEGIN
      INSERT INTO public.public_task_listings(task_id, listed) VALUES (NEW.task_id, NEW.public_preview) ON CONFLICT (task_id) DO NOTHING;
    EXCEPTION WHEN OTHERS THEN
      RAISE WARNING 'Public preview could not be saved for task %: %', NEW.task_id, SQLERRM;
    END;
  END IF;
  RETURN NEW;
END $function$;
CREATE TRIGGER list_paid_post_publicly AFTER UPDATE OF task_id ON public.pending_task_posts FOR EACH ROW EXECUTE FUNCTION public.list_paid_post_publicly();

REVOKE ALL ON FUNCTION public.set_post_public_preview(uuid, boolean), public.list_paid_post_publicly() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.set_post_public_preview(uuid, boolean) TO authenticated;
