-- Team-only accounts browse marketplace sections read-only; Finance and Moderator read Support and the Suggestion Box.
CREATE OR REPLACE FUNCTION public.team_can(operation text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 SELECT coalesce(CASE public.current_team_role()::text
 WHEN 'super_admin' THEN true
 WHEN 'admin' THEN operation IN ('directory','reports','support','messages','tasks','waitlist','activity','disputes','founding','payouts','support_read','messages_read')
 WHEN 'moderator' THEN operation IN ('reports','messages','support_read','messages_read')
 WHEN 'support' THEN operation IN ('support','messages','support_read','messages_read')
 WHEN 'verifier' THEN false
 WHEN 'finance' THEN operation IN ('finance','payouts','support_read','messages_read')
 ELSE false END,false)
$function$;

-- A team-only account: an active team member with no marketplace profile of their own.
CREATE OR REPLACE FUNCTION public.is_team_viewer()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 SELECT public.current_team_role() IS NOT NULL
  AND EXISTS(SELECT FROM public.employees e WHERE e.user_id=auth.uid() AND NOT e.linked)
$function$;
REVOKE ALL ON FUNCTION public.is_team_viewer() FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.check_request_access()
 RETURNS void
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE path text:=coalesce(current_setting('request.path',true),'');
 method text:=upper(coalesce(nullif(current_setting('request.method',true),''),'GET'));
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
 -- Team-only accounts are view-only outside the Admin panel: the one table write they make is a report's status update.
 IF left(path,5)<>'/rpc/' AND method NOT IN ('GET','HEAD','OPTIONS') AND NOT (path='/reports' AND method='PATCH') THEN
 RAISE EXCEPTION 'Team accounts can view this section but cannot change it.' USING ERRCODE='42501'; END IF;
 IF left(path,5)='/rpc/' AND left(path,11)<>'/rpc/admin_' AND substring(path from 6) NOT IN (
 'current_team_role','assert_workspace_access','member_directory','manage_employee','is_admin','is_super_admin','is_finance_admin',
 'activate_employee_profile','personal_inbox','direct_thread','send_direct_message','mark_direct_messages_read','direct_message_unread',
 'open_task_board','worker_public_profile','worker_directory','feature_enabled','public_connecting','community_stats','platform_flags',
 'get_connecting_flags','connecting_flags','public_worker_rating','get_public_flags','public_explore','connecting_snapshot','public_connecting_snapshot',
 'team_recipients','connecting_overview','connecting_earning','task_public_plan','resolve_public_task','public_journey','task_phase_overview','task_message_unread','feature_access','founding_status','get_feature_flags','public_feature_flags','get_platform_flags','public_community_stats','plan_config',
 'hourly_items','hourly_view','task_timeline','milestone_valuation','mark_task_messages_read',
 'quote_center','task_client_presence') THEN
 RAISE EXCEPTION 'Activate a personal marketplace profile for this action.' USING ERRCODE='42501'; END IF;
 END IF;
END $function$;

DO $browse$
DECLARE r record; def text;
BEGIN
 FOR r IN SELECT * FROM (VALUES
  -- Reading tickets and suggestions is open to every team role; replying stays with team_can('support').
  ('admin_support_tickets','public.team_can(''support'')','public.team_can(''support_read'')'),
  ('admin_suggestions','public.team_can(''support'')','public.team_can(''support_read'')'),
  -- Reading member conversations is open to every team role; writing and marking read stay with team_can('messages').
  ('admin_direct_threads','public.team_can(''messages'')','public.team_can(''messages_read'')'),
  ('direct_thread','staff AND NOT public.team_can(''messages'')','staff AND NOT public.team_can(''messages_read'')'),
  -- Team-only accounts cannot write in their own team conversation.
  ('send_direct_message','IF char_length(msg) NOT BETWEEN 1 AND 2000 THEN','IF (_member_id IS NULL OR _member_id = uid) AND public.is_team_viewer() THEN RAISE EXCEPTION ''Team accounts can read this conversation but cannot write in it.''; END IF;
  IF char_length(msg) NOT BETWEEN 1 AND 2000 THEN'),
  -- Team-only accounts browse open quotation requests and open tasks; they hold no conversations or interest of their own.
  ('quote_center','IF NOT public.quote_access(uid) THEN','IF NOT public.quote_access(uid) AND NOT public.is_team_viewer() THEN'),
  ('connecting_overview','IF r = ''worker'' THEN','IF r = ''worker'' OR public.is_team_viewer() THEN')
 ) AS v(fn,old,new) LOOP
  IF (SELECT count(*) FROM pg_proc p WHERE p.pronamespace='public'::regnamespace AND p.proname=r.fn)<>1 THEN
   RAISE EXCEPTION 'Expected exactly one function named %', r.fn;
  END IF;
  SELECT pg_get_functiondef(p.oid) INTO def FROM pg_proc p WHERE p.pronamespace='public'::regnamespace AND p.proname=r.fn;
  IF position(r.old in def)=0 THEN RAISE EXCEPTION 'Expected access check is missing in %', r.fn; END IF;
  EXECUTE replace(def,r.old,r.new);
 END LOOP;
END $browse$;

ALTER POLICY "Owners and staff read support attachments" ON storage.objects
 USING (bucket_id = 'support-attachments' AND ((storage.foldername(name))[1] = ((SELECT auth.uid()))::text OR (SELECT public.team_can('support_read'))));

NOTIFY pgrst, 'reload schema';
