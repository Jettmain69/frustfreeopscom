-- Workers browse first and link their bank account when they send interest (owner, 15 Dec 2026).
-- Reading open tasks no longer needs payout verification; start_task_negotiation, submit_quote_offer,
-- send_quote_message, book_task_call, respond_task_agreement and request_withdrawal keep their checks.
CREATE OR REPLACE FUNCTION public.worker_task_feed() RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE uid uuid := (select auth.uid());
BEGIN
 IF uid IS NULL OR NOT EXISTS(SELECT 1 FROM public.user_roles WHERE user_id=uid AND role='worker') THEN RAISE EXCEPTION 'Workers only'; END IF;
 RETURN jsonb_build_object('tasks',coalesce((SELECT jsonb_agg(t ORDER BY t.created_at DESC,t.id) FROM public.tasks t WHERE t.status='open' AND t.client_id<>uid AND (t.deadline IS NULL OR t.deadline>now())
   AND NOT public.task_is_urgent(t.urgent,t.deadline,t.created_at)
   AND NOT EXISTS(SELECT 1 FROM public.hidden_tasks h WHERE h.worker_id=uid AND h.task_id=t.id)),'[]'::jsonb),
 'hidden_high_value_count',0,'config',public.plan_config());
END $$;

ALTER POLICY "Clients and workers can view eligible tasks" ON public.tasks USING (((client_id = (SELECT auth.uid())) AND (EXISTS (SELECT 1 FROM public.user_roles r WHERE r.user_id = (SELECT auth.uid()) AND r.role = 'client'::public.app_role))) OR ((EXISTS (SELECT 1 FROM public.user_roles r WHERE r.user_id = (SELECT auth.uid()) AND r.role = 'worker'::public.app_role)) AND ((locked_by = (SELECT auth.uid())) OR (status = 'open'::public.task_status))));

DO $do$
DECLARE d text; x text := 'IF is_worker AND NOT public.worker_payout_verified(uid) THEN RAISE EXCEPTION ''Complete automated payout verification to start taking tasks.''; END IF; ';
BEGIN
 d := pg_get_functiondef('public.open_task_board(boolean)'::regprocedure);
 IF position(x in d)=0 THEN RAISE EXCEPTION 'board payout check not found'; END IF;
 EXECUTE replace(d,x,'');
 d := pg_get_functiondef('public.sync_verification_reminder()'::regprocedure);
 x := 'Complete payout verification to stay eligible for your next payout.';
 IF position(x in d)=0 THEN RAISE EXCEPTION 'reminder wording not found'; END IF;
 EXECUTE replace(d,x,'Complete your profile: add your payout details so you can receive funds.');
END $do$;