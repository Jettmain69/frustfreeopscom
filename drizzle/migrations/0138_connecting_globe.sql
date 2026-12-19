INSERT INTO public.platform_config(key, enabled, description) VALUES
 ('connecting_enabled', true, 'Connecting: the interactive globe section for clients and workers.'),
 ('connecting_effects_enabled', true, 'Connecting: stars, nebula and shooting stars behind the globe.'),
 ('connecting_maintenance', false, 'Connecting: show a maintenance notice instead of the globe.')
ON CONFLICT (key) DO NOTHING;

DROP POLICY "Signed-in members can read platform flags" ON public.platform_config;
CREATE POLICY "Signed-in members can read platform flags" ON public.platform_config FOR SELECT TO authenticated
 USING ((SELECT auth.uid()) IS NOT NULL AND key IN ('high_value_tasks_enabled','dto_waitlist_open','connecting_enabled','connecting_effects_enabled','connecting_maintenance'));

CREATE OR REPLACE FUNCTION public.admin_set_connecting_flag(_key text, _enabled boolean) RETURNS void
 LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $fn$
BEGIN
  IF NOT public.is_super_admin() THEN RAISE EXCEPTION 'Only super-admins can change Connecting settings'; END IF;
  IF _key NOT IN ('connecting_enabled','connecting_effects_enabled','connecting_maintenance') OR _enabled IS NULL THEN RAISE EXCEPTION 'Unknown Connecting setting'; END IF;
  UPDATE public.platform_config SET enabled = _enabled, updated_at = now(), updated_by = (SELECT auth.uid()) WHERE key = _key;
END $fn$;
REVOKE ALL ON FUNCTION public.admin_set_connecting_flag(text, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_set_connecting_flag(text, boolean) TO authenticated;

-- The one read path for the globe. Read-only; every row is limited to what the caller may already see elsewhere.
CREATE OR REPLACE FUNCTION public.connecting_overview() RETURNS jsonb
 LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO '' AS $fn$
DECLARE uid uuid := (SELECT auth.uid()); r public.app_role; me_country text; tasks jsonb := '[]'::jsonb; my_tasks jsonb := '[]'::jsonb; countries jsonb; conns jsonb;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Sign in required'; END IF;
  IF NOT public.feature_enabled('connecting_enabled') THEN RAISE EXCEPTION 'Connecting is switched off'; END IF;
  r := public.active_role(uid);
  SELECT upper(nullif(btrim(p.country), '')) INTO me_country FROM public.profiles p WHERE p.user_id = uid;

  IF r = 'worker' THEN
    -- Same eligibility as open_task_board (Home and Dashtask together), plus the client's country.
    SELECT coalesce(jsonb_agg(x.j ORDER BY x.created_at DESC, x.id), '[]'::jsonb) INTO tasks FROM (
      SELECT t.created_at, t.id, jsonb_build_object('id',t.id,'title',t.title,'description',t.description,'category',t.category,'tags',t.tags,
        'price',coalesce(t.approved_price,t.price),'deadline',t.deadline,'created_at',t.created_at,
        'client_name',coalesce(nullif(btrim(p.name),''),'Client'),'country',upper(nullif(btrim(p.country),'')),
        'is_funded',t.paid_at IS NOT NULL,'pricing_type',t.pricing_type,'hourly_rate',t.hourly_rate,'max_hours',t.max_hours,
        'has_plan',EXISTS(SELECT 1 FROM public.project_blueprints b WHERE b.task_id=t.id AND b.status IN ('proposed','agreed')),
        'awaiting_decision',EXISTS(SELECT 1 FROM public.task_negotiations n WHERE n.task_id=t.id AND n.worker_id=uid AND n.status='active'),
        'declined',EXISTS(SELECT 1 FROM public.task_negotiations n WHERE n.task_id=t.id AND n.worker_id=uid AND n.status='declined')) AS j
      FROM public.tasks t LEFT JOIN public.profiles p ON p.user_id=t.client_id
      WHERE t.status='open' AND (t.deadline IS NULL OR t.deadline>now())
        AND (public.task_post_expires_at(t.pricing_type,t.urgent,t.deadline,t.created_at) IS NULL OR public.task_post_expires_at(t.pricing_type,t.urgent,t.deadline,t.created_at)>now())
        AND t.client_id<>uid
        AND NOT EXISTS(SELECT 1 FROM public.hidden_tasks h WHERE h.worker_id=uid AND h.task_id=t.id)
      ORDER BY t.created_at DESC, t.id LIMIT 500) x;
  ELSE
    SELECT coalesce(jsonb_agg(jsonb_build_object('id',t.id,'title',t.title,'category',t.category,'price',coalesce(t.approved_price,t.price),
      'deadline',t.deadline,'created_at',t.created_at,'is_funded',t.paid_at IS NOT NULL,'pricing_type',t.pricing_type,'hourly_rate',t.hourly_rate,'max_hours',t.max_hours,
      'platform_fee',t.platform_fee,'country',me_country,
      'interest_count',(SELECT count(*) FROM public.task_negotiations n WHERE n.task_id=t.id AND n.status='active')) ORDER BY t.created_at DESC, t.id), '[]'::jsonb)
    INTO my_tasks FROM public.tasks t WHERE t.client_id=uid AND t.status='open';
  END IF;

  -- Country totals. Member counts under 5 are withheld so no one can be singled out.
  SELECT coalesce(jsonb_agg(jsonb_build_object('code',c.code,'open_tasks',c.open_tasks,
      'workers',CASE WHEN c.workers>=5 THEN c.workers END,'clients',CASE WHEN c.clients>=5 THEN c.clients END)), '[]'::jsonb)
  INTO countries FROM (
    SELECT s.code, sum(s.open_tasks)::int AS open_tasks, sum(s.workers)::int AS workers, sum(s.clients)::int AS clients FROM (
      SELECT upper(btrim(p.country)) AS code, count(*) AS open_tasks, 0 AS workers, 0 AS clients
      FROM public.tasks t JOIN public.profiles p ON p.user_id=t.client_id
      WHERE t.status='open' AND (t.deadline IS NULL OR t.deadline>now()) AND nullif(btrim(p.country),'') IS NOT NULL
        AND (public.task_post_expires_at(t.pricing_type,t.urgent,t.deadline,t.created_at) IS NULL OR public.task_post_expires_at(t.pricing_type,t.urgent,t.deadline,t.created_at)>now())
      GROUP BY 1
      UNION ALL
      SELECT upper(btrim(p.country)), 0, count(*) FILTER (WHERE ur.role='worker'), count(*) FILTER (WHERE ur.role='client')
      FROM public.profiles p JOIN public.user_roles ur ON ur.user_id=p.user_id
      WHERE nullif(btrim(p.country),'') IS NOT NULL AND NOT p.access_revoked GROUP BY 1) s
    GROUP BY s.code) c;

  -- The caller's own relationships only, in the role they are using.
  SELECT coalesce(jsonb_agg(x.j ORDER BY x.at DESC, x.id), '[]'::jsonb) INTO conns FROM (
    SELECT n.started_at AS at, n.id, jsonb_build_object('id',n.id,'kind','interest','state','interest','task_id',t.id,'title',t.title,'category',t.category,
      'price',coalesce(t.approved_price,t.price),'pricing_type',t.pricing_type,'hourly_rate',t.hourly_rate,'max_hours',t.max_hours,'deadline',t.deadline,
      'at',n.started_at,'review_due',NULL,'side',r,
      'other_id',CASE WHEN r='client' THEN n.worker_id END,
      'other_name',coalesce(nullif(btrim(o.name),''),CASE WHEN r='client' THEN 'Worker' ELSE 'Client' END),
      'other_country',upper(nullif(btrim(o.country),'')),'client_country',CASE WHEN r='client' THEN me_country ELSE upper(nullif(btrim(o.country),'')) END,
      'worker_country',CASE WHEN r='worker' THEN me_country ELSE upper(nullif(btrim(o.country),'')) END) AS j
    FROM public.task_negotiations n JOIN public.tasks t ON t.id=n.task_id
      LEFT JOIN public.profiles o ON o.user_id = CASE WHEN r='client' THEN n.worker_id ELSE n.client_id END
    WHERE n.status='active' AND t.status='open' AND ((r='worker' AND n.worker_id=uid) OR (r='client' AND n.client_id=uid))
    UNION ALL
    SELECT q.at, q.id, q.j FROM (
      SELECT coalesce(e.created_at, s.submitted_at, t.locked_at, t.created_at) AS at, t.id, jsonb_build_object('id',t.id,'kind','task',
        'state',CASE WHEN t.status='agreement_pending' THEN 'agreement' WHEN t.status='submitted' THEN 'review' WHEN t.status='disputed' THEN 'dispute'
                     WHEN t.status IN ('approved','resolved') THEN 'completed' WHEN t.revision_note IS NOT NULL THEN 'revision' ELSE 'active' END,
        'task_id',t.id,'title',t.title,'category',t.category,'price',coalesce(t.approved_price,t.price),'pricing_type',t.pricing_type,'hourly_rate',t.hourly_rate,'max_hours',t.max_hours,
        'deadline',t.deadline,'at',coalesce(e.created_at, s.submitted_at, t.locked_at, t.created_at),
        'review_due',CASE WHEN t.status='submitted' AND t.pricing_type IS DISTINCT FROM 'hourly' THEN s.submitted_at + public.review_window() END,
        'side',r,'other_id',CASE WHEN r='client' THEN w.wid END,
        'other_name',coalesce(nullif(btrim(o.name),''),CASE WHEN r='client' THEN 'Worker' ELSE 'Client' END),
        'other_country',upper(nullif(btrim(o.country),'')),'client_country',CASE WHEN r='client' THEN me_country ELSE upper(nullif(btrim(o.country),'')) END,
        'worker_country',CASE WHEN r='worker' THEN me_country ELSE upper(nullif(btrim(o.country),'')) END,
        'credited',e.id IS NOT NULL) AS j
      FROM public.tasks t
        CROSS JOIN LATERAL (SELECT coalesce(t.locked_by, (SELECT a.worker_id FROM public.task_agreements a WHERE a.task_id=t.id AND a.status='pending' ORDER BY a.created_at DESC LIMIT 1)) AS wid) w
        LEFT JOIN public.profiles o ON o.user_id = CASE WHEN r='client' THEN w.wid ELSE t.client_id END
        LEFT JOIN LATERAL (SELECT s1.submitted_at FROM public.submissions s1 WHERE s1.task_id=t.id ORDER BY s1.submitted_at DESC LIMIT 1) s ON true
        LEFT JOIN LATERAL (SELECT e1.id, e1.created_at FROM public.earnings_ledger e1 WHERE e1.task_id=t.id AND e1.worker_id=w.wid ORDER BY e1.created_at DESC LIMIT 1) e ON true
      WHERE t.status IN ('agreement_pending','locked','submitted','disputed','approved','resolved') AND w.wid IS NOT NULL
        AND ((r='worker' AND w.wid=uid) OR (r='client' AND t.client_id=uid))
      ORDER BY 1 DESC LIMIT 300) q
  ) x;

  RETURN jsonb_build_object('role',r,'country',me_country,'tasks',tasks,'my_tasks',my_tasks,'countries',countries,'connections',conns);
END $fn$;
REVOKE ALL ON FUNCTION public.connecting_overview() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.connecting_overview() TO authenticated;

-- A worker's own wallet credit with the countries of the project behind it. Read-only.
CREATE OR REPLACE FUNCTION public.connecting_earning(_id uuid) RETURNS jsonb
 LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO '' AS $fn$
DECLARE uid uuid := (SELECT auth.uid()); result jsonb;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Sign in required'; END IF;
  SELECT jsonb_build_object('id',e.id,'amount',e.amount,'gross_amount',e.gross_amount,'commission_amount',e.commission_amount,'created_at',e.created_at,
    'title',t.title,'client_country',upper(nullif(btrim(c.country),'')),'worker_country',upper(nullif(btrim(w.country),'')))
  INTO result FROM public.earnings_ledger e JOIN public.tasks t ON t.id=e.task_id
    LEFT JOIN public.profiles c ON c.user_id=t.client_id LEFT JOIN public.profiles w ON w.user_id=e.worker_id
  WHERE e.id=_id AND e.worker_id=uid;
  IF result IS NULL THEN RAISE EXCEPTION 'Earning not found'; END IF;
  RETURN result;
END $fn$;
REVOKE ALL ON FUNCTION public.connecting_earning(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.connecting_earning(uuid) TO authenticated;

-- Doorbell only (no data): the worker's screen refreshes when a withdrawal or wallet credit changes.
CREATE TRIGGER ring_payout_requests AFTER INSERT OR UPDATE ON public.payout_requests FOR EACH ROW EXECUTE FUNCTION public.ring_users('worker_id');
CREATE TRIGGER ring_earnings_ledger AFTER INSERT ON public.earnings_ledger FOR EACH ROW EXECUTE FUNCTION public.ring_users('worker_id');