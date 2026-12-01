ALTER TABLE public.worker_notifications DROP CONSTRAINT IF EXISTS worker_notifications_kind_check;
ALTER TABLE public.worker_notifications ADD CONSTRAINT worker_notifications_kind_check CHECK (kind = ANY (ARRAY['premium_match','premium_selected','direct_selected','deadline_half','deadline_24h','deadline_2h','call_booked','budget_proposed','agreement_ready','task_cancelled','not_a_fit','work_submitted','worker_interested','worker_assigned','meeting_link']));

ALTER TABLE public.scheduled_calls ADD COLUMN IF NOT EXISTS meeting_link text;

CREATE OR REPLACE FUNCTION public.set_call_meeting_link(_call_id uuid, _link text)
 RETURNS public.scheduled_calls
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE uid uuid := (select auth.uid()); c public.scheduled_calls; t public.tasks; link text := NULLIF(btrim(coalesce(_link,'')),'');
BEGIN
 IF uid IS NULL THEN RAISE EXCEPTION 'Sign in required'; END IF;
 SELECT * INTO c FROM public.scheduled_calls WHERE id=_call_id FOR UPDATE;
 IF NOT FOUND OR (c.client_id IS DISTINCT FROM uid AND c.worker_id IS DISTINCT FROM uid) THEN RAISE EXCEPTION 'Call not found'; END IF;
 IF c.status<>'booked' THEN RAISE EXCEPTION 'This call is closed'; END IF;
 IF link IS NOT NULL AND (link !~* '^https://[^[:space:]]+$' OR length(link)>500) THEN RAISE EXCEPTION 'Enter a meeting link starting with https://'; END IF;
 UPDATE public.scheduled_calls SET meeting_link=link WHERE id=c.id RETURNING * INTO c;
 IF link IS NOT NULL THEN
  SELECT * INTO t FROM public.tasks WHERE id=c.task_id;
  INSERT INTO public.worker_notifications(worker_id,task_id,kind,title,body)
  VALUES(CASE WHEN uid=c.client_id THEN c.worker_id ELSE c.client_id END,t.id,'meeting_link',t.title,'A meeting link was added for your call. Open Scheduled calls on your dashboard to join.')
  ON CONFLICT(worker_id,task_id,kind) DO UPDATE SET read_at=NULL, created_at=now();
 END IF;
 RETURN c;
END $function$;
REVOKE EXECUTE ON FUNCTION public.set_call_meeting_link(uuid,text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.set_call_meeting_link(uuid,text) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.my_scheduled_calls()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE uid uuid := (select auth.uid());
BEGIN
 IF uid IS NULL THEN RAISE EXCEPTION 'Sign in required'; END IF;
 RETURN coalesce((SELECT jsonb_agg(jsonb_build_object('id',c.id,'task_id',c.task_id,'task_title',t.title,'task_status',t.status,'client_id',c.client_id,'worker_id',c.worker_id,
   'client_name',coalesce(NULLIF(cp.business_name,''),cp.name),'worker_name',wp.name,'scheduled_at',c.scheduled_at,'timezone',c.timezone,'status',c.status,'meeting_link',c.meeting_link,
   'proposal',(SELECT jsonb_build_object('id',p.id,'amount',p.amount,'proposed_by',p.proposed_by,'status',p.status) FROM public.task_budget_proposals p WHERE p.call_id=c.id AND p.status IN ('pending','confirmed') ORDER BY p.created_at DESC LIMIT 1)) ORDER BY c.scheduled_at)
  FROM public.scheduled_calls c JOIN public.tasks t ON t.id=c.task_id JOIN public.profiles cp ON cp.user_id=c.client_id JOIN public.profiles wp ON wp.user_id=c.worker_id
  WHERE (c.client_id=uid OR c.worker_id=uid) AND c.status IN ('booked','completed') AND t.status IN ('scheduling_open','payment_due')),'[]'::jsonb);
END $function$;

CREATE OR REPLACE FUNCTION public.reject_call_worker(_call_id uuid)
 RETURNS public.scheduled_calls
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE c public.scheduled_calls; t public.tasks;
BEGIN
 SELECT * INTO c FROM public.scheduled_calls WHERE id=_call_id;
 IF NOT FOUND OR c.client_id IS DISTINCT FROM (select auth.uid()) THEN RAISE EXCEPTION 'Call not found'; END IF;
 SELECT * INTO t FROM public.tasks WHERE id=c.task_id FOR UPDATE;
 SELECT * INTO c FROM public.scheduled_calls WHERE id=_call_id FOR UPDATE;
 IF c.status<>'booked' OR t.status<>'scheduling_open' THEN RAISE EXCEPTION 'This call can no longer be closed'; END IF;
 IF c.scheduled_at>now() THEN RAISE EXCEPTION 'You can do this after the call time'; END IF;
 UPDATE public.scheduled_calls SET status='cancelled', meeting_link=NULL WHERE id=c.id RETURNING * INTO c;
 UPDATE public.task_budget_proposals SET status='superseded',decided_at=now() WHERE call_id=c.id AND status='pending';
 INSERT INTO public.worker_notifications(worker_id,task_id,kind,title,body) VALUES(c.worker_id,t.id,'not_a_fit',t.title,'The client decided to look for another worker for this task. Thanks for your time on the call.') ON CONFLICT(worker_id,task_id,kind) DO NOTHING;
 RETURN c;
END $function$;

DROP FUNCTION IF EXISTS public.save_professional_profile(text,text,integer);
CREATE FUNCTION public.save_professional_profile(_bio text, _portfolio_url text, _years integer, _skills text[] DEFAULT NULL)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE uid uuid := (select auth.uid()); b text := NULLIF(btrim(coalesce(_bio,'')),''); u text := NULLIF(btrim(coalesce(_portfolio_url,'')),''); s text[];
BEGIN
  IF uid IS NULL OR NOT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id=uid AND role='worker') THEN RAISE EXCEPTION 'Workers only'; END IF;
  IF b IS NOT NULL AND length(b) > 500 THEN RAISE EXCEPTION 'Bio must be 500 characters or fewer'; END IF;
  IF u IS NOT NULL AND (u !~* '^https?://' OR length(u) > 500) THEN RAISE EXCEPTION 'Enter a valid link'; END IF;
  IF _years IS NOT NULL AND (_years < 0 OR _years > 60) THEN RAISE EXCEPTION 'Years of experience must be between 0 and 60'; END IF;
  IF _skills IS NOT NULL THEN
    SELECT coalesce(array_agg(q.tag ORDER BY q.ord),'{}'::text[]) INTO s FROM (SELECT DISTINCT ON (lower(btrim(x))) btrim(x) AS tag, ord FROM unnest(_skills) WITH ORDINALITY AS a(x,ord) WHERE btrim(x)<>'' ORDER BY lower(btrim(x)), ord) q;
    IF cardinality(s) > 12 THEN RAISE EXCEPTION 'Add up to 12 skill tags'; END IF;
    IF EXISTS (SELECT 1 FROM unnest(s) x WHERE length(x) > 40) THEN RAISE EXCEPTION 'Each skill tag must be 40 characters or fewer'; END IF;
  END IF;
  UPDATE public.profiles SET bio=b, portfolio_url=u, years_experience=_years, skills=coalesce(s,skills) WHERE user_id=uid;
END $function$;
REVOKE EXECUTE ON FUNCTION public.save_professional_profile(text,text,integer,text[]) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.save_professional_profile(text,text,integer,text[]) TO authenticated, service_role;