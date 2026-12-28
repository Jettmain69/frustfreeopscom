-- Section access by team role. Team Management and every other owner-level control stay with
-- is_super_admin(); nothing here changes accounts, money rules or stored records.
CREATE OR REPLACE FUNCTION public.team_can(operation text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 SELECT coalesce(CASE public.current_team_role()::text
 WHEN 'super_admin' THEN true
 WHEN 'admin' THEN operation IN ('directory','reports','support','messages','tasks','waitlist','activity','disputes','founding','payouts')
 WHEN 'moderator' THEN operation IN ('reports','messages')
 WHEN 'support' THEN operation IN ('support','messages')
 WHEN 'verifier' THEN false
 WHEN 'finance' THEN operation IN ('finance','payouts')
 ELSE false END,false)
$function$;

DO $scope$
DECLARE r record; def text; changed text;
BEGIN
 FOR r IN SELECT * FROM (VALUES
  ('admin_founding_overview','public.is_super_admin()','public.team_can(''founding'')'),
  ('admin_founding_memberships','public.is_super_admin()','public.team_can(''founding'')'),
  ('admin_founding_audit','public.is_super_admin()','public.team_can(''founding'')'),
  ('admin_founding_backfill_preview','public.is_super_admin()','public.team_can(''founding'')'),
  ('admin_run_founding_backfill','public.is_super_admin()','public.team_can(''founding'')'),
  ('admin_set_founding_membership','public.is_super_admin()','public.team_can(''founding'')'),
  ('admin_resend_founding_welcome','public.is_super_admin()','public.team_can(''founding'')'),
  ('admin_set_founding_campaign','public.is_super_admin()','public.team_can(''founding'')'),
  ('admin_set_community_exclusion','public.is_super_admin()','public.team_can(''founding'')'),
  ('admin_resolve_dispute','public.is_admin()','public.team_can(''disputes'')'),
  ('admin_hourly_award','public.is_admin()','public.team_can(''disputes'')'),
  ('admin_hourly_incident','public.is_admin()','public.team_can(''disputes'')'),
  ('admin_hourly_misses','public.is_admin()','public.team_can(''disputes'')'),
  ('hourly_items','public.is_admin()','public.team_can(''disputes'')'),
  ('hourly_view','public.is_admin()','public.team_can(''disputes'')'),
  ('milestone_valuation','public.is_admin()','public.team_can(''disputes'')'),
  ('admin_payout_requests','public.team_can(''finance'')','public.team_can(''payouts'')')
 ) AS v(fn,old,new) LOOP
  IF (SELECT count(*) FROM pg_proc p WHERE p.pronamespace='public'::regnamespace AND p.proname=r.fn)<>1 THEN
   RAISE EXCEPTION 'Expected exactly one function named %', r.fn;
  END IF;
  SELECT pg_get_functiondef(p.oid) INTO def FROM pg_proc p WHERE p.pronamespace='public'::regnamespace AND p.proname=r.fn;
  IF position(r.old in def)=0 THEN RAISE EXCEPTION 'Expected access check is missing in %', r.fn; END IF;
  changed:=replace(def,r.old,r.new);
  EXECUTE changed;
 END LOOP;
END $scope$;

-- Dispute reviewers read the conversation of a disputed or resolved task only.
CREATE OR REPLACE FUNCTION public.can_read_task_thread(_task_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 SELECT (select auth.uid()) IS NOT NULL AND ((select public.is_admin())
  OR ((select public.team_can('disputes')) AND EXISTS(SELECT 1 FROM public.tasks t WHERE t.id = _task_id AND t.status IN ('disputed','resolved')))
  OR EXISTS(SELECT 1 FROM public.tasks t WHERE t.id = _task_id AND t.client_id = (select auth.uid()))
  OR EXISTS(SELECT 1 FROM public.task_assignments a WHERE a.task_id = _task_id AND a.worker_id = (select auth.uid())));
$function$;

DROP POLICY "Participants and admins read dispute evidence" ON public.dispute_evidence_links;
CREATE POLICY "Participants and admins read dispute evidence" ON public.dispute_evidence_links FOR SELECT TO authenticated
 USING ((SELECT public.team_can('disputes')) OR task_id IN (SELECT t.id FROM public.tasks t
  WHERE t.client_id = (SELECT auth.uid()) OR t.locked_by = (SELECT auth.uid())));

DROP POLICY "Admins read reports" ON public.reports;
CREATE POLICY "Admins read reports" ON public.reports FOR SELECT TO authenticated USING ((SELECT public.team_can('reports')));
DROP POLICY "Admins update reports" ON public.reports;
CREATE POLICY "Admins update reports" ON public.reports FOR UPDATE TO authenticated
 USING ((SELECT public.team_can('reports'))) WITH CHECK ((SELECT public.team_can('reports')));

DROP POLICY "Task participants read submission files" ON storage.objects;
CREATE POLICY "Task participants read submission files" ON storage.objects FOR SELECT TO authenticated
 USING (bucket_id = 'submission-files' AND ((SELECT public.is_admin())
  OR ((SELECT public.team_can('disputes')) AND EXISTS (SELECT 1 FROM public.tasks t
   WHERE t.id::text = (storage.foldername(objects.name))[1] AND t.status IN ('disputed','resolved')))
  OR EXISTS (SELECT 1 FROM public.tasks t WHERE t.id::text = (storage.foldername(objects.name))[1]
   AND (t.locked_by = (SELECT auth.uid()) OR t.client_id = (SELECT auth.uid())))));

DROP POLICY "Owners and staff read support attachments" ON storage.objects;
CREATE POLICY "Owners and staff read support attachments" ON storage.objects FOR SELECT TO authenticated
 USING (bucket_id = 'support-attachments' AND ((storage.foldername(name))[1] = (SELECT auth.uid())::text
  OR (SELECT public.team_can('support'))));

-- Team-only accounts may call the dispute-review functions; each one checks its own capability.
CREATE OR REPLACE FUNCTION public.check_request_access()
 RETURNS void
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE path text:=coalesce(current_setting('request.path',true),'');
BEGIN
 IF auth.role()<>'authenticated' THEN RETURN; END IF;
 IF NOT public.session_is_active() THEN RAISE EXCEPTION 'This session has ended. Sign in again.' USING ERRCODE='28000'; END IF;
 IF NOT public.session_is_assured() THEN RAISE EXCEPTION 'Enter your authenticator code to continue.' USING ERRCODE='28000'; END IF;
 IF EXISTS(SELECT FROM public.profiles WHERE user_id=auth.uid() AND deactivated_at IS NOT NULL)
 AND path NOT IN ('/profiles','/user_roles','/rpc/current_team_role','/rpc/account_settings') THEN
 RAISE EXCEPTION 'Reactivate your account to continue.' USING ERRCODE='42501'; END IF;
 IF EXISTS(SELECT FROM public.employees WHERE user_id=auth.uid() AND NOT linked) THEN
 IF public.current_team_role() IS NULL AND path NOT IN ('/profiles','/user_roles','/rpc/current_team_role') THEN
 RAISE EXCEPTION 'Employee access is inactive' USING ERRCODE='42501'; END IF;
 IF left(path,5)='/rpc/' AND left(path,11)<>'/rpc/admin_' AND substring(path from 6) NOT IN (
 'current_team_role','assert_workspace_access','member_directory','manage_employee','is_admin','is_super_admin','is_finance_admin',
 'activate_employee_profile','personal_inbox','direct_thread','send_direct_message','mark_direct_messages_read','direct_message_unread',
 'open_task_board','worker_public_profile','worker_directory','feature_enabled','public_connecting','community_stats','platform_flags',
 'get_connecting_flags','connecting_flags','public_worker_rating','get_public_flags','public_explore','connecting_snapshot','public_connecting_snapshot',
 'team_recipients','connecting_overview','connecting_earning','task_public_plan','resolve_public_task','public_journey','task_phase_overview','task_message_unread','feature_access','founding_status','get_feature_flags','public_feature_flags','get_platform_flags','public_community_stats','plan_config',
 'hourly_items','hourly_view','task_timeline','milestone_valuation','mark_task_messages_read') THEN
 RAISE EXCEPTION 'Activate a personal marketplace profile for this action.' USING ERRCODE='42501'; END IF;
 END IF;
END $function$;

DO $followup$
DECLARE r record; def text;
BEGIN
 FOR r IN SELECT * FROM (VALUES
  -- Every team member's administrative change is recorded, not only a Super Admin's.
  ('log_admin_change','NOT public.is_admin()','public.current_team_role() IS NULL')
 ) AS v(fn,old,new) LOOP
  IF (SELECT count(*) FROM pg_proc p WHERE p.pronamespace='public'::regnamespace AND p.proname=r.fn)<>1 THEN
   RAISE EXCEPTION 'Expected exactly one function named %', r.fn;
  END IF;
  SELECT pg_get_functiondef(p.oid) INTO def FROM pg_proc p WHERE p.pronamespace='public'::regnamespace AND p.proname=r.fn;
  IF position(r.old in def)=0 THEN RAISE EXCEPTION 'Expected access check is missing in %', r.fn; END IF;
  EXECUTE replace(def,r.old,r.new);
 END LOOP;
END $followup$;

NOTIFY pgrst, 'reload schema';