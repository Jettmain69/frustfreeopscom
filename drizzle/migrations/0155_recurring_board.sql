-- Optional client creation key makes a retried save idempotent without merging similar schedules.
ALTER TABLE public.recurring_task_schedules ADD COLUMN IF NOT EXISTS creation_key uuid;
CREATE UNIQUE INDEX IF NOT EXISTS recurring_creation ON public.recurring_task_schedules(client_id,creation_key);
-- Publication still goes through the existing checked hourly / paid post RPCs.
-- A schedule is not itself a paid task. Reuse the sweep's unique occurrence.
CREATE OR REPLACE FUNCTION public.prepare_recurring_review(_id uuid, _first boolean)
RETURNS public.client_task_drafts LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE u uuid:=public.require_client_tools(); r public.recurring_task_schedules;
 d public.client_task_drafts; due timestamptz;
BEGIN
 IF public.active_role(u)<>'client' THEN RAISE EXCEPTION 'Switch to Client first'; END IF;
 IF _first THEN
  SELECT * INTO r FROM public.recurring_task_schedules WHERE id=_id AND client_id=u AND next_index=0 AND status='active' FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Open Upcoming Tasks to review this occurrence'; END IF;
  INSERT INTO public.client_task_drafts(client_id,schedule_id,occurrence_index,scheduled_at,configuration)
   VALUES(u,r.id,0,r.next_run_at,r.configuration) ON CONFLICT(schedule_id,occurrence_index) DO NOTHING;
  SELECT * INTO d FROM public.client_task_drafts WHERE schedule_id=r.id AND occurrence_index=0 AND client_id=u;
 ELSE
  SELECT * INTO d FROM public.client_task_drafts WHERE client_id=u AND id=_id;
  SELECT * INTO r FROM public.recurring_task_schedules WHERE id=d.schedule_id AND client_id=u;
 END IF;
 IF d.status IS DISTINCT FROM 'draft' OR r.id IS NULL OR r.status IN ('paused','cancelled') OR r.end_local AT TIME ZONE r.timezone < now()
 THEN RAISE EXCEPTION 'Occurrence unavailable. Check the schedule and posting history.'; END IF;
 -- Anchor at the original local start to avoid month-end drift and DST errors.
 due:=public.recurring_occurrence(r.start_local,r.frequency,r.interval_days,d.occurrence_index+1,r.timezone);
 IF d.scheduled_at IS DISTINCT FROM public.recurring_occurrence(r.start_local,r.frequency,r.interval_days,d.occurrence_index,r.timezone) THEN
  due:=public.recurring_occurrence(d.scheduled_at AT TIME ZONE r.timezone,r.frequency,r.interval_days,1,r.timezone);
 END IF;
 IF due<=now() THEN RAISE EXCEPTION 'This occurrence has ended. Review the next draft.'; END IF;
 d.configuration:=jsonb_set(d.configuration,'{deadline}',to_jsonb(due));
 RETURN d;
END $$;
REVOKE ALL ON FUNCTION public.prepare_recurring_review(uuid,boolean) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.prepare_recurring_review(uuid,boolean) TO authenticated;
CREATE OR REPLACE FUNCTION public.start_client_draft_post(_draft_id uuid, _configuration jsonb, _worker_id uuid DEFAULT NULL::uuid)
 RETURNS pending_task_posts
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE u uuid:=public.require_client_tools(); d public.client_task_drafts; p public.pending_task_posts; c jsonb:=public.clean_task_configuration(_configuration); BEGIN
SELECT * INTO d FROM public.client_task_drafts WHERE id=_draft_id AND client_id=u FOR UPDATE; IF NOT FOUND THEN RAISE EXCEPTION 'Draft not found'; END IF;
IF d.post_id IS NOT NULL THEN SELECT * INTO p FROM public.pending_task_posts WHERE id=d.post_id; RETURN p; END IF; IF d.status<>'draft' THEN RAISE EXCEPTION 'Draft already published'; END IF;
IF d.schedule_id IS NOT NULL THEN
  d:=public.prepare_recurring_review(d.id,false);
  c:=jsonb_set(c,'{deadline}',d.configuration->'deadline');
 END IF;
IF c->>'pricing_type'<>'fixed' THEN RAISE EXCEPTION 'Fixed-price draft required'; END IF;
p:=public.start_task_post(c->>'title',c->>'description',c->>'category',(c->>'fixed_price')::numeric,(c->>'deadline')::timestamptz,ARRAY(SELECT jsonb_array_elements_text(c->'tags')),(c->>'urgent')::boolean);
IF _worker_id IS NOT NULL THEN PERFORM public.set_task_preferred_worker(p.id,NULL,_worker_id); END IF;
UPDATE public.client_task_drafts SET configuration=c,post_id=p.id,status='reviewing',read_at=now() WHERE id=d.id; RETURN p; END $function$;
CREATE OR REPLACE FUNCTION public.post_client_hourly_draft(_draft_id uuid, _configuration jsonb, _worker_id uuid DEFAULT NULL::uuid)
 RETURNS tasks
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE u uuid:=public.require_client_tools(); d public.client_task_drafts; t public.tasks; c jsonb:=public.clean_task_configuration(_configuration); BEGIN
SELECT * INTO d FROM public.client_task_drafts WHERE id=_draft_id AND client_id=u FOR UPDATE; IF NOT FOUND THEN RAISE EXCEPTION 'Draft not found'; END IF;
IF d.task_id IS NOT NULL THEN SELECT * INTO t FROM public.tasks WHERE id=d.task_id; RETURN t; END IF; IF d.status<>'draft' THEN RAISE EXCEPTION 'Draft already in review'; END IF;
IF d.schedule_id IS NOT NULL THEN
  d:=public.prepare_recurring_review(d.id,false);
  c:=jsonb_set(c,'{deadline}',d.configuration->'deadline');
 END IF;
IF c->>'pricing_type'<>'hourly' THEN RAISE EXCEPTION 'Hourly draft required'; END IF;
t:=public.post_hourly_task(c->>'title',c->>'description',c->>'category',(c->>'hourly_rate')::numeric,(c->>'max_hours')::numeric,NULL,ARRAY(SELECT jsonb_array_elements_text(c->'tags')),true);
IF _worker_id IS NOT NULL THEN PERFORM public.set_task_preferred_worker(NULL,t.id,_worker_id); END IF;
UPDATE public.client_task_drafts SET configuration=c,task_id=t.id,status='published',read_at=now() WHERE id=d.id; RETURN t; END $function$;
CREATE OR REPLACE FUNCTION public.save_recurring_schedule(_id uuid, _name text, _configuration jsonb, _frequency text, _interval_days integer, _timezone text, _start_local timestamp without time zone, _end_local timestamp without time zone, _max_occurrences integer)
 RETURNS recurring_task_schedules
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE u uuid := public.require_client_tools(); r public.recurring_task_schedules; c jsonb := public.clean_task_configuration(_configuration || jsonb_build_object('deadline','')); i integer:=0; n timestamptz; BEGIN
IF public.active_role(u)<>'client' THEN RAISE EXCEPTION 'Switch to Client first'; END IF;
IF _id IS NULL AND _configuration->>'creation_key' IS NOT NULL THEN
 PERFORM 1 FROM public.profiles WHERE user_id=u FOR UPDATE;
 SELECT * INTO r FROM public.recurring_task_schedules WHERE client_id=u AND creation_key=(_configuration->>'creation_key')::uuid;
 IF FOUND THEN RETURN r; END IF;
END IF;
IF length(btrim(coalesce(_name,''))) NOT BETWEEN 1 AND 140 THEN RAISE EXCEPTION 'Enter a schedule name'; END IF;
IF _frequency IS NULL OR _frequency NOT IN ('daily','weekly','monthly','custom') OR _interval_days IS NULL OR _interval_days NOT BETWEEN 1 AND 365 THEN RAISE EXCEPTION 'Invalid frequency'; END IF;
IF _timezone IS NULL OR NOT EXISTS(SELECT 1 FROM pg_timezone_names WHERE name=_timezone) THEN RAISE EXCEPTION 'Choose a valid timezone'; END IF;
IF _start_local IS NULL OR (_end_local IS NULL AND _max_occurrences IS NULL) OR (_end_local IS NOT NULL AND _end_local<_start_local) OR (_max_occurrences IS NOT NULL AND _max_occurrences NOT BETWEEN 1 AND 10000) THEN RAISE EXCEPTION 'Choose a start and an end date or repetition limit'; END IF;
IF _id IS NOT NULL THEN SELECT * INTO r FROM public.recurring_task_schedules WHERE id=_id AND client_id=u FOR UPDATE; IF NOT FOUND OR r.status IN ('cancelled','finished') THEN RAISE EXCEPTION 'Editable schedule not found'; END IF; i:=r.next_index; END IF;
n:=public.recurring_occurrence(_start_local,_frequency,_interval_days,i,_timezone);
WHILE n<now() AND i<10000 LOOP i:=i+1; n:=public.recurring_occurrence(_start_local,_frequency,_interval_days,i,_timezone); END LOOP;
IF (_max_occurrences IS NOT NULL AND i>=_max_occurrences) OR (_end_local IS NOT NULL AND n>(_end_local AT TIME ZONE _timezone)) THEN RAISE EXCEPTION 'Schedule has no future occurrences'; END IF;
IF _id IS NOT NULL AND i<>r.next_index AND EXISTS(SELECT FROM public.client_task_drafts WHERE schedule_id=r.id AND occurrence_index=r.next_index AND status='draft') THEN
 RAISE EXCEPTION 'Review the prepared draft before moving this occurrence into the past';
END IF;
IF _id IS NULL THEN INSERT INTO public.recurring_task_schedules(creation_key,client_id,name,configuration,frequency,interval_days,timezone,start_local,end_local,max_occurrences,next_index,next_run_at) VALUES((_configuration->>'creation_key')::uuid,u,btrim(_name),c,_frequency,_interval_days,_timezone,_start_local,_end_local,_max_occurrences,i,n) RETURNING * INTO r;
ELSE UPDATE public.recurring_task_schedules SET name=btrim(_name),configuration=c,frequency=_frequency,interval_days=_interval_days,timezone=_timezone,start_local=_start_local,end_local=_end_local,max_occurrences=_max_occurrences,next_index=i,next_run_at=n,updated_at=now() WHERE id=_id RETURNING * INTO r; END IF; UPDATE public.client_task_drafts SET configuration=c,scheduled_at=n
 WHERE schedule_id=r.id AND occurrence_index=i AND status='draft' AND scheduled_at>now();
RETURN r; END $function$;
-- Read existing links as well as new ones. Never copy an unfunded draft into tasks.
CREATE INDEX IF NOT EXISTS recurring_board_task ON public.client_task_drafts(task_id) WHERE schedule_id IS NOT NULL;
-- Apply the same opportunity checks to cards, public links and new interest.
CREATE OR REPLACE FUNCTION public.recurring_available(t public.tasks, viewer uuid) RETURNS boolean
 LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT NOT EXISTS (
  SELECT FROM public.client_task_drafts d JOIN public.recurring_task_schedules s ON s.id=d.schedule_id
  WHERE d.task_id=t.id AND d.client_id=t.client_id AND (
    d.status<>'published' OR s.status NOT IN ('active','finished')
    OR (s.end_local IS NOT NULL AND s.end_local AT TIME ZONE s.timezone<now())
    OR (t.preferred_worker_id IS NOT NULL AND t.preferred_worker_id IS DISTINCT FROM viewer)
    OR (t.paid_at IS NULL AND t.pricing_type<>'hourly')
    OR EXISTS(SELECT FROM public.client_task_drafts earlier JOIN public.tasks nt ON nt.id=earlier.task_id
      WHERE earlier.schedule_id=s.id AND earlier.occurrence_index<d.occurrence_index AND nt.status='open'
       AND (nt.deadline IS NULL OR nt.deadline>now()) AND (nt.preferred_worker_id IS NULL OR nt.preferred_worker_id=viewer)
       AND coalesce(public.task_post_expires_at(nt.pricing_type,nt.urgent,nt.deadline,nt.created_at),'infinity')>now())
  )
 )
$$;
REVOKE ALL ON FUNCTION public.recurring_available(public.tasks,uuid) FROM PUBLIC,anon,authenticated;
CREATE OR REPLACE FUNCTION public.guard_recurring_application() RETURNS trigger
 LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF EXISTS(SELECT FROM public.tasks t WHERE t.id=NEW.task_id AND NOT public.recurring_available(t,NEW.worker_id)) THEN
  RAISE EXCEPTION 'This occurrence is no longer available';
 END IF;
 RETURN NEW;
END $$;
CREATE OR REPLACE TRIGGER recurring_interest BEFORE INSERT ON public.task_negotiations FOR EACH ROW EXECUTE FUNCTION public.guard_recurring_application();
CREATE OR REPLACE TRIGGER recurring_application BEFORE INSERT ON public.fixed_applications FOR EACH ROW EXECUTE FUNCTION public.guard_recurring_application();
CREATE OR REPLACE FUNCTION public.open_task_board(_fast boolean DEFAULT false)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$ DECLARE uid uuid:=(select auth.uid()); is_worker boolean; BEGIN IF uid IS NULL THEN RAISE EXCEPTION 'Sign in required'; END IF; is_worker:=public.active_role(uid)='worker'; RETURN coalesce((SELECT jsonb_agg(jsonb_build_object('recurrence',CASE WHEN s.id IS NOT NULL THEN
 (CASE WHEN s.frequency='custom' THEN 'Every '||s.interval_days||' days' ELSE initcap(s.frequency) END)
 ||' · '||s.timezone END,'id',t.id,'title',t.title,'description',t.description,'category',t.category,'tags',t.tags,'price',coalesce(t.approved_price,t.price),'deadline',t.deadline,'created_at',t.created_at,'client_name',coalesce(nullif(btrim(p.name),''),'Client'),'client_avatar_url',p.avatar_url,'client_last_seen_at',p.last_seen_at,'is_funded',t.paid_at IS NOT NULL,'pricing_type',t.pricing_type,'hourly_rate',t.hourly_rate,'max_hours',t.max_hours,'urgent',public.task_is_urgent(t.urgent,t.deadline,t.created_at),'has_plan',EXISTS(SELECT 1 FROM public.project_blueprints b WHERE b.task_id=t.id AND b.status IN ('proposed','agreed')),'awaiting_decision',EXISTS(SELECT 1 FROM public.task_negotiations n WHERE n.task_id=t.id AND n.worker_id=uid AND n.status='active'),'declined',EXISTS(SELECT 1 FROM public.task_negotiations n WHERE n.task_id=t.id AND n.worker_id=uid AND n.status='declined')) ORDER BY t.created_at DESC,t.id) FROM public.tasks t LEFT JOIN public.profiles p ON p.user_id=t.client_id
 LEFT JOIN LATERAL (SELECT a.* FROM public.client_task_drafts a WHERE a.task_id=t.id AND a.client_id=t.client_id AND a.schedule_id IS NOT NULL ORDER BY a.created_at LIMIT 1) d ON true
 LEFT JOIN public.recurring_task_schedules s ON s.id=d.schedule_id AND s.client_id=t.client_id
 WHERE t.status='open' AND (t.deadline IS NULL OR t.deadline>now()) AND (public.task_post_expires_at(t.pricing_type,t.urgent,t.deadline,t.created_at) IS NULL OR public.task_post_expires_at(t.pricing_type,t.urgent,t.deadline,t.created_at)>now()) AND (NOT is_worker OR t.client_id<>uid) AND NOT EXISTS(SELECT 1 FROM public.hidden_tasks h WHERE h.worker_id=uid AND h.task_id=t.id) AND (d.id IS NULL OR public.recurring_available(t,uid))
 AND ((s.id IS NOT NULL AND NOT coalesce(_fast,false)) OR public.task_is_urgent(t.urgent,t.deadline,t.created_at)=coalesce(_fast,false))),'[]'::jsonb); END $function$;

CREATE OR REPLACE FUNCTION public.task_is_public(_task_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  SELECT public.feature_enabled('public_connecting_enabled') AND EXISTS (
    SELECT 1 FROM public.tasks t JOIN public.public_task_listings l ON l.task_id = t.id AND l.listed
      JOIN public.profiles p ON p.user_id = t.client_id
    WHERE t.id = _task_id AND t.status = 'open' AND public.recurring_available(t,NULL) AND t.taken_down_at IS NULL AND t.preferred_worker_id IS NULL
      AND (t.deadline IS NULL OR t.deadline > now())
      AND (public.task_post_expires_at(t.pricing_type, t.urgent, t.deadline, t.created_at) IS NULL OR public.task_post_expires_at(t.pricing_type, t.urgent, t.deadline, t.created_at) > now())
      AND NOT coalesce(p.access_revoked, false) AND p.banned_at IS NULL)
$function$;

CREATE OR REPLACE FUNCTION public.worker_task_feed()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE uid uuid := (select auth.uid());
BEGIN
 IF uid IS NULL OR NOT EXISTS(SELECT 1 FROM public.user_roles WHERE user_id=uid AND role='worker') THEN RAISE EXCEPTION 'Workers only'; END IF;
 RETURN jsonb_build_object('tasks',coalesce((SELECT jsonb_agg(t ORDER BY t.created_at DESC,t.id) FROM public.tasks t WHERE t.status='open' AND public.recurring_available(t,uid) AND t.client_id<>uid AND (t.deadline IS NULL OR t.deadline>now())
   AND NOT public.task_is_urgent(t.urgent,t.deadline,t.created_at)
   AND NOT EXISTS(SELECT 1 FROM public.hidden_tasks h WHERE h.worker_id=uid AND h.task_id=t.id)),'[]'::jsonb),
 'hidden_high_value_count',0,'config',public.plan_config());
END $function$;

CREATE OR REPLACE FUNCTION public.connecting_overview()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE uid uuid := (SELECT auth.uid()); r public.app_role; me_country text; me_state text; tasks jsonb := '[]'::jsonb; my_tasks jsonb := '[]'::jsonb; countries jsonb; conns jsonb;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Sign in required'; END IF;
  IF NOT public.feature_enabled('connecting_enabled') THEN RAISE EXCEPTION 'Connecting is switched off'; END IF;
  r := public.active_role(uid);
  SELECT upper(nullif(btrim(p.country), '')), nullif(btrim(p.state),'') INTO me_country, me_state FROM public.profiles p WHERE p.user_id = uid;

  IF r = 'worker' THEN
    -- Same eligibility as open_task_board (Home and Dashtask together), plus the client's country.
    SELECT coalesce(jsonb_agg(x.j ORDER BY x.created_at DESC, x.id), '[]'::jsonb) INTO tasks FROM (
      SELECT t.created_at, t.id, jsonb_build_object('id',t.id,'title',t.title,'description',t.description,'category',t.category,'tags',t.tags,
        'price',coalesce(t.approved_price,t.price),'deadline',t.deadline,'created_at',t.created_at,
        'client_name',coalesce(nullif(btrim(p.name),''),'Client'),'country',upper(nullif(btrim(p.country),'')),'state',nullif(btrim(p.state),''),
        'is_funded',t.paid_at IS NOT NULL,'pricing_type',t.pricing_type,'hourly_rate',t.hourly_rate,'max_hours',t.max_hours,
        'has_plan',EXISTS(SELECT 1 FROM public.project_blueprints b WHERE b.task_id=t.id AND b.status IN ('proposed','agreed')),
        'awaiting_decision',EXISTS(SELECT 1 FROM public.task_negotiations n WHERE n.task_id=t.id AND n.worker_id=uid AND n.status='active'),
        'declined',EXISTS(SELECT 1 FROM public.task_negotiations n WHERE n.task_id=t.id AND n.worker_id=uid AND n.status='declined')) AS j
      FROM public.tasks t LEFT JOIN public.profiles p ON p.user_id=t.client_id
      WHERE t.status='open' AND public.recurring_available(t,uid) AND (t.deadline IS NULL OR t.deadline>now())
        AND (public.task_post_expires_at(t.pricing_type,t.urgent,t.deadline,t.created_at) IS NULL OR public.task_post_expires_at(t.pricing_type,t.urgent,t.deadline,t.created_at)>now())
        AND t.client_id<>uid
        AND NOT EXISTS(SELECT 1 FROM public.hidden_tasks h WHERE h.worker_id=uid AND h.task_id=t.id)
      ORDER BY t.created_at DESC, t.id LIMIT 500) x;
  ELSE
    SELECT coalesce(jsonb_agg(jsonb_build_object('id',t.id,'title',t.title,'category',t.category,'price',coalesce(t.approved_price,t.price),
      'deadline',t.deadline,'created_at',t.created_at,'is_funded',t.paid_at IS NOT NULL,'pricing_type',t.pricing_type,'hourly_rate',t.hourly_rate,'max_hours',t.max_hours,
      'platform_fee',t.platform_fee,'country',me_country,'state',me_state,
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
      WHERE t.status='open' AND public.recurring_available(t,uid) AND (t.deadline IS NULL OR t.deadline>now()) AND nullif(btrim(p.country),'') IS NOT NULL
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
      'other_country',upper(nullif(btrim(o.country),'')),'other_state',nullif(btrim(o.state),''),'client_state',CASE WHEN r='client' THEN me_state ELSE nullif(btrim(o.state),'') END,'worker_state',CASE WHEN r='worker' THEN me_state ELSE nullif(btrim(o.state),'') END,'client_country',CASE WHEN r='client' THEN me_country ELSE upper(nullif(btrim(o.country),'')) END,
      'worker_country',CASE WHEN r='worker' THEN me_country ELSE upper(nullif(btrim(o.country),'')) END) AS j
    FROM public.task_negotiations n JOIN public.tasks t ON t.id=n.task_id
      LEFT JOIN public.profiles o ON o.user_id = CASE WHEN r='client' THEN n.worker_id ELSE n.client_id END
    WHERE n.status='active' AND t.status='open' AND ((r='worker' AND n.worker_id=uid) OR (r='client' AND n.client_id=uid))
    UNION ALL
    SELECT q.at, q.id, q.j FROM (
      SELECT coalesce(e.created_at, s.submitted_at, t.locked_at, t.created_at) AS at, t.id, jsonb_build_object('id',t.id,'kind','task',
        'state',CASE WHEN t.status='agreement_pending' THEN 'agreement' WHEN t.status='submitted' THEN 'review' WHEN t.status='disputed' THEN 'dispute'
                     WHEN t.status='approved' OR (t.status='resolved' AND e.id IS NOT NULL) THEN 'completed' WHEN t.status='resolved' THEN 'resolved' WHEN t.revision_note IS NOT NULL THEN 'revision' ELSE 'active' END,
        'task_id',t.id,'title',t.title,'category',t.category,'price',coalesce(t.approved_price,t.price),'pricing_type',t.pricing_type,'hourly_rate',t.hourly_rate,'max_hours',t.max_hours,
        'deadline',t.deadline,'at',coalesce(e.created_at, s.submitted_at, t.locked_at, t.created_at),
        'review_due',CASE WHEN t.status='submitted' AND t.pricing_type IS DISTINCT FROM 'hourly' THEN s.submitted_at + public.review_window() END,
        'side',r,'other_id',CASE WHEN r='client' THEN w.wid END,
        'other_name',coalesce(nullif(btrim(o.name),''),CASE WHEN r='client' THEN 'Worker' ELSE 'Client' END),
        'other_country',upper(nullif(btrim(o.country),'')),'other_state',nullif(btrim(o.state),''),'client_state',CASE WHEN r='client' THEN me_state ELSE nullif(btrim(o.state),'') END,'worker_state',CASE WHEN r='worker' THEN me_state ELSE nullif(btrim(o.state),'') END,'client_country',CASE WHEN r='client' THEN me_country ELSE upper(nullif(btrim(o.country),'')) END,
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

  RETURN jsonb_build_object('role',r,'country',me_country,'state',me_state,'tasks',tasks,'my_tasks',my_tasks,'countries',countries,'connections',conns);
END $function$;
-- A paused or ended series cannot start a fresh checkout from an old review link.
CREATE OR REPLACE FUNCTION public.can_check_out_occurrence(post uuid) RETURNS boolean
 LANGUAGE sql SECURITY DEFINER STABLE SET search_path='' AS $$
 SELECT NOT EXISTS (
  SELECT FROM public.client_task_drafts d JOIN public.recurring_task_schedules s ON s.id=d.schedule_id
  JOIN public.pending_task_posts p ON p.id=d.post_id
  WHERE d.post_id=post AND (s.status IN ('paused','cancelled') OR
   s.end_local AT TIME ZONE s.timezone < now() OR p.deadline<=now())
 )
$$;
REVOKE ALL ON FUNCTION public.can_check_out_occurrence(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.can_check_out_occurrence(uuid) TO service_role;
NOTIFY pgrst,'reload schema';
