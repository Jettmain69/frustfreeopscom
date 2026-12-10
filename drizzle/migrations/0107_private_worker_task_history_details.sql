CREATE OR REPLACE FUNCTION public.my_worker_task_history() RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE uid uuid := (select auth.uid()); result jsonb;
BEGIN
 IF uid IS NULL THEN RAISE EXCEPTION 'Sign in required'; END IF;
 result := public.worker_public_profile(uid);
 RETURN jsonb_set(result, '{history}', coalesce((
 SELECT jsonb_agg(h.entry || jsonb_build_object(
 'description', t.description, 'tags', t.tags, 'deadline', t.deadline,
 'pricing_type', t.pricing_type, 'hourly_rate', t.hourly_rate,
 'max_hours', t.max_hours,
 'hours_worked', CASE WHEN t.locked_by = uid THEN t.hours_worked ELSE NULL END,
 'finished_at', CASE WHEN t.locked_by = uid AND t.status::text IN ('approved','resolved') THEN (SELECT min(e.created_at) FROM public.earnings_ledger e WHERE e.task_id=t.id AND e.worker_id=uid) ELSE NULL END,
 'cancelled_at', CASE WHEN t.locked_by = uid THEN t.cancelled_at ELSE NULL END
 ) ORDER BY h.entry->>'started_at' DESC)
 FROM jsonb_array_elements(result->'history') AS h(entry)
 JOIN public.tasks t ON t.id = (h.entry->>'id')::uuid
 WHERE EXISTS (SELECT 1 FROM public.task_assignments a WHERE a.task_id=t.id AND a.worker_id=uid)
 ), '[]'::jsonb));
END $$;
REVOKE EXECUTE ON FUNCTION public.my_worker_task_history() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.my_worker_task_history() TO authenticated, service_role;