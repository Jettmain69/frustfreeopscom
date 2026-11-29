ALTER TABLE public.worker_notifications DROP CONSTRAINT worker_notifications_kind_check;
ALTER TABLE public.worker_notifications ADD CONSTRAINT worker_notifications_kind_check CHECK(kind IN ('premium_match','premium_selected','direct_selected','deadline_half','deadline_24h','deadline_2h'));
CREATE OR REPLACE FUNCTION public.initialize_worker_task_access() RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE uid uuid := (select auth.uid());
BEGIN
 IF uid IS NULL OR NOT EXISTS(SELECT 1 FROM public.user_roles WHERE user_id=uid AND role='worker') THEN RAISE EXCEPTION 'Workers only'; END IF;
 IF EXISTS(SELECT 1 FROM public.worker_monthly_task_access WHERE worker_id=uid AND month_start=public.plan_month()) THEN RETURN; END IF;
 PERFORM 1 FROM public.profiles WHERE user_id=uid FOR UPDATE;
 INSERT INTO public.worker_monthly_task_access(worker_id,month_start,task_ids)
 SELECT uid,public.plan_month(),ARRAY(SELECT t.id FROM public.tasks t WHERE t.status='open' AND t.approved_price>(public.plan_config()->>'high_value_threshold')::numeric AND t.client_id<>uid AND (t.deadline IS NULL OR t.deadline>now()) ORDER BY t.created_at,t.id LIMIT (public.plan_config()->>'worker_monthly_limit')::integer)
 ON CONFLICT(worker_id,month_start) DO NOTHING;
END $$;