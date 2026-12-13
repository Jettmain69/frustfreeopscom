CREATE OR REPLACE FUNCTION public.client_activity_records(_from timestamptz DEFAULT NULL,_to timestamptz DEFAULT NULL,_event text DEFAULT NULL,_search text DEFAULT '',_status text DEFAULT NULL,_oldest boolean DEFAULT false,_page integer DEFAULT 0)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO '' AS $function$
DECLARE u uuid:=public.require_client_tools(false); s text:=lower(btrim(coalesce(_search,''))); result jsonb; BEGIN
WITH base AS (
SELECT e.id,e.task_id,t.title,e.created_at,
CASE WHEN e.event='created' THEN 'creation' WHEN e.task_state->>'paid_at' IS NOT NULL AND e.previous_state->>'paid_at' IS NULL THEN 'payment' WHEN e.task_state->>'hourly_charge_status'='failed' AND e.previous_state->>'hourly_charge_status' IS DISTINCT FROM 'failed' THEN 'payment' WHEN e.task_state->>'status' IN ('approved','resolved') AND e.previous_state->>'status' IS DISTINCT FROM e.task_state->>'status' THEN 'completion' WHEN e.task_state->>'status'='submitted' AND e.previous_state->>'status' IS DISTINCT FROM 'submitted' THEN 'submission' WHEN e.task_state->>'status'='locked' AND e.previous_state->>'status'='submitted' THEN 'revision' WHEN e.task_state->>'locked_by' IS NOT NULL AND e.previous_state->>'locked_by' IS DISTINCT FROM e.task_state->>'locked_by' THEN 'assignment' WHEN e.task_state->>'status'='cancelled' AND e.previous_state->>'status' IS DISTINCT FROM 'cancelled' THEN 'cancellation' WHEN e.task_state->>'status'='disputed' AND e.previous_state->>'status' IS DISTINCT FROM 'disputed' THEN 'dispute' ELSE 'other' END AS event,
CASE WHEN e.task_state->>'hourly_charge_status'='failed' AND e.previous_state->>'hourly_charge_status' IS DISTINCT FROM 'failed' THEN 'failed' WHEN e.task_state->>'status'='cancelled' THEN 'cancelled' WHEN e.task_state->>'hourly_charge_status' IN ('pending','processing') AND e.task_state->>'hours_approved_at' IS NOT NULL THEN 'pending' ELSE 'successful' END AS status,
-- A payment is shown where it was confirmed and again where the paid task was completed.
(e.task_state->>'payment_reference' IS NOT NULL AND ((e.task_state->>'paid_at' IS NOT NULL AND e.previous_state->>'paid_at' IS NULL)
  OR (e.task_state->>'status' IN ('approved','resolved') AND e.previous_state->>'status' IS DISTINCT FROM e.task_state->>'status'))) AS has_payment,
e.task_state->>'payment_reference' AS ref,
t.category,t.pricing_type,w.name AS worker_name,
jsonb_build_object('work',CASE WHEN t.pricing_type='hourly' AND t.hours_worked IS NOT NULL THEN round(t.hourly_rate*t.hours_worked,2) ELSE t.price END,'fee',t.platform_fee,'hourly_rate',t.hourly_rate,'hours',t.hours_worked,'paid_at',t.paid_at,'received',t.received_payment_amount,'currency',coalesce(t.received_payment_currency,'USD'),'task_status',t.status::text) AS money
FROM public.task_events e JOIN public.tasks t ON t.id=e.task_id LEFT JOIN public.profiles w ON w.user_id=t.locked_by WHERE t.client_id=u
),events AS (
SELECT id,task_id,title,created_at,event,status,CASE WHEN has_payment THEN ref END AS transaction_reference,category,pricing_type,worker_name,CASE WHEN has_payment THEN money END AS transaction FROM base
UNION ALL SELECT f.id,f.task_id,t.title,coalesce(f.completed_at,f.created_at),'refund',CASE f.status WHEN 'completed' THEN 'successful' WHEN 'failed' THEN 'failed' ELSE 'pending' END,f.provider_reference,t.category,t.pricing_type,w.name,
CASE WHEN f.provider_reference IS NOT NULL THEN jsonb_build_object('refund',f.amount,'currency',coalesce(f.currency,'USD'),'task_status',t.status::text) END
FROM public.task_refunds f JOIN public.tasks t ON t.id=f.task_id LEFT JOIN public.profiles w ON w.user_id=t.locked_by WHERE f.client_id=u AND t.client_id=u
),filtered AS(SELECT * FROM events WHERE (_from IS NULL OR created_at>=_from) AND (_to IS NULL OR created_at<=_to) AND (_event IS NULL OR event=_event)
 AND (s='' OR position(s in lower(title))>0 OR position(s in task_id::text)>0 OR position(s in lower(coalesce(worker_name,'')))>0 OR position(s in lower(coalesce(category,'')))>0 OR position(s in event)>0)
 AND (_status IS NULL OR status=_status)),paged AS(SELECT * FROM filtered ORDER BY CASE WHEN _oldest THEN created_at END ASC,CASE WHEN NOT _oldest THEN created_at END DESC,id LIMIT 30 OFFSET greatest(_page,0)*30)
SELECT jsonb_build_object('records',coalesce((SELECT jsonb_agg(to_jsonb(p) ORDER BY CASE WHEN _oldest THEN p.created_at END ASC,CASE WHEN NOT _oldest THEN p.created_at END DESC,p.id) FROM paged p),'[]'),'total',(SELECT count(*) FROM filtered),'types',(SELECT coalesce(jsonb_agg(DISTINCT event),'[]') FROM events)) INTO result; RETURN result; END $function$;

-- Favorites are a Client Pro feature: a Free client can remove a saved worker but not add one.
CREATE OR REPLACE FUNCTION public.set_favorite_worker(_worker_id uuid, _favorite boolean)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $function$
DECLARE uid uuid := (SELECT auth.uid());
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Sign in required'; END IF;
  IF NOT EXISTS(SELECT 1 FROM public.user_roles WHERE user_id=uid AND role='client') THEN RAISE EXCEPTION 'Only clients can save favorite workers'; END IF;
  IF EXISTS(SELECT 1 FROM public.profiles WHERE user_id=uid AND access_revoked) THEN RAISE EXCEPTION 'This account''s access has been revoked. Contact support.'; END IF;
  IF _worker_id IS NULL OR _worker_id=uid THEN RAISE EXCEPTION 'You cannot save yourself as a favorite'; END IF;
  IF NOT coalesce(_favorite,false) THEN
    DELETE FROM public.favorite_workers WHERE client_id=uid AND worker_id=_worker_id;
    RETURN false;
  END IF;
  IF public.current_plan() IS DISTINCT FROM 'pro' THEN RAISE EXCEPTION 'Favorites are part of Client Pro'; END IF;
  IF NOT EXISTS(SELECT 1 FROM public.user_roles WHERE user_id=_worker_id AND role='worker') THEN RAISE EXCEPTION 'Worker not found'; END IF;
  INSERT INTO public.favorite_workers(client_id,worker_id) VALUES(uid,_worker_id) ON CONFLICT DO NOTHING;
  RETURN true;
END $function$;

-- The hourly work timer starts when the worker is assigned and stops when the task leaves "in progress".
CREATE OR REPLACE FUNCTION public.sync_hourly_timer() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $function$
BEGIN
  IF NEW.pricing_type IS DISTINCT FROM 'hourly' THEN RETURN NEW; END IF;
  IF NEW.status::text='locked' AND NEW.locked_by IS NOT NULL AND OLD.status::text NOT IN ('locked','submitted') THEN
    INSERT INTO public.task_time_entries(task_id,worker_id) SELECT NEW.id, NEW.locked_by
    WHERE NOT EXISTS(SELECT 1 FROM public.task_time_entries WHERE task_id=NEW.id AND ended_at IS NULL);
  ELSIF OLD.status::text='locked' AND NEW.status::text<>'locked' THEN
    UPDATE public.task_time_entries SET ended_at=now() WHERE task_id=NEW.id AND ended_at IS NULL;
  END IF;
  RETURN NEW;
END $function$;
REVOKE ALL ON FUNCTION public.sync_hourly_timer() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS sync_hourly_timer ON public.tasks;
CREATE TRIGGER sync_hourly_timer AFTER UPDATE OF status ON public.tasks FOR EACH ROW EXECUTE FUNCTION public.sync_hourly_timer();