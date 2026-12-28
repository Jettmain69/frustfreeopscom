-- Keep broad legacy table policies limited to the owner-level role.
-- Grant narrower designations access to specific SECURITY DEFINER operations.
CREATE OR REPLACE FUNCTION public.is_admin() RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT public.is_super_admin()
$$;
CREATE OR REPLACE FUNCTION public.team_can(operation text) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT coalesce(CASE public.current_team_role()::text
 WHEN 'super_admin' THEN true
 WHEN 'admin' THEN operation IN ('directory','reports','support','messages','tasks','waitlist','activity')
 WHEN 'moderator' THEN operation IN ('reports','messages')
 WHEN 'support' THEN operation IN ('support','messages')
 WHEN 'verifier' THEN false
 WHEN 'finance' THEN operation='finance'
 ELSE false END,false)
$$;
REVOKE ALL ON FUNCTION public.team_can(text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.team_can(text) TO authenticated;
DO $scope$
DECLARE f record;
BEGIN
 FOR f IN SELECT p.oid, v.cap FROM pg_proc p JOIN (VALUES
 ('admin_activity_list','activity'), ('admin_dto_waitlist','waitlist'),
 ('admin_task_list','tasks'),('admin_task_detail','tasks'),('admin_take_down_task','tasks'),
 ('admin_overview','tasks'),('member_directory','directory'),
 ('admin_report_list','reports'),('admin_flagged_messages','reports'),
 ('admin_support_tickets','support'),('admin_update_support_ticket','support'),('admin_suggestions','support'),
 ('admin_payout_requests','finance'),('admin_revenue_overview','finance'),
 ('admin_direct_threads','messages'),('direct_thread','messages'),('direct_message_unread','messages'),
 ('send_direct_message','messages'),('mark_direct_messages_read','messages')
 ) v(fn,cap) ON p.proname=v.fn WHERE p.pronamespace='public'::regnamespace LOOP
 EXECUTE replace(pg_get_functiondef(f.oid),'public.is_admin()',format('public.team_can(%L)',f.cap));
 END LOOP;
END $scope$;

-- Restore the original platform session, MFA and deactivation checks.
CREATE OR REPLACE FUNCTION public.check_request_access() RETURNS void LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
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
 'team_recipients','connecting_overview','connecting_earning','task_public_plan','resolve_public_task','public_journey','task_phase_overview','task_message_unread','feature_access','founding_status','get_feature_flags','public_feature_flags','get_platform_flags','public_community_stats','plan_config') THEN
 RAISE EXCEPTION 'Activate a personal marketplace profile for this action.' USING ERRCODE='42501'; END IF;
 END IF;
END $$;

CREATE OR REPLACE FUNCTION public.activate_employee_profile(chosen public.app_role,display_name text,country_code text,region text,accepted boolean)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE uid uuid:=auth.uid(); address text;
BEGIN
 PERFORM public.assert_workspace_access();
 PERFORM pg_advisory_xact_lock(873210);
 IF public.current_team_role() IS NULL OR chosen IS NULL OR accepted IS NOT TRUE OR length(trim(coalesce(display_name,''))) NOT BETWEEN 2 AND 100
 OR public.valid_registration_state(country_code,region) IS NOT TRUE THEN RAISE EXCEPTION 'Choose a role, valid location and name, and accept the terms'; END IF;
 SELECT u.email INTO address FROM auth.users u JOIN public.employees e ON e.user_id=u.id
 WHERE u.id=uid AND e.status='active' AND NOT e.linked AND u.email_confirmed_at IS NOT NULL FOR UPDATE OF e;
 IF address IS NULL OR EXISTS(SELECT FROM public.profiles WHERE user_id=uid) OR EXISTS(SELECT FROM public.user_roles WHERE user_id=uid) THEN
 RAISE EXCEPTION 'This account cannot activate another marketplace profile'; END IF;
 UPDATE public.employees SET linked=true WHERE user_id=uid;
 INSERT INTO public.profiles(user_id,name,email,country,state,main_role,active_role,agreed_to_terms,agreed_at,terms_accepted_at,plan,worker_plan)
 VALUES(uid,trim(display_name),address,country_code,region,chosen,chosen,true,now(),now(),'free','free');
 INSERT INTO public.user_roles(user_id,role) VALUES(uid,chosen);
END $$;
REVOKE ALL ON FUNCTION public.activate_employee_profile(public.app_role,text,text,text,boolean) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.activate_employee_profile(public.app_role,text,text,text,boolean) TO authenticated;

-- Suggestions can also come from genuine identities without a marketplace profile.
ALTER TABLE public.suggestions DROP CONSTRAINT IF EXISTS suggestions_user_id_fkey;
ALTER TABLE public.suggestions ADD CONSTRAINT suggestions_user_id_fkey FOREIGN KEY(user_id) REFERENCES auth.users(id) ON DELETE CASCADE NOT VALID;

-- Verified designation is stamped by the database, never taken from message input.
CREATE OR REPLACE FUNCTION public.stamp_staff_message() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF NEW.sender_id IS DISTINCT FROM auth.uid() THEN RAISE EXCEPTION 'Invalid sender'; END IF;
 IF NEW.from_staff THEN
 IF NOT public.team_can('messages') THEN RAISE EXCEPTION 'Staff messaging permission required'; END IF;
 NEW.sender_name:=initcap(replace(public.current_team_role()::text,'_',' '));
 END IF;
 RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS staff_designation ON public.direct_messages;
CREATE TRIGGER staff_designation BEFORE INSERT ON public.direct_messages FOR EACH ROW EXECUTE FUNCTION public.stamp_staff_message();

-- A private conversation is keyed by its two participants. Staff permissions
-- never confer access to another pair's history.
CREATE TABLE IF NOT EXISTS public.personal_messages(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), sender uuid NOT NULL REFERENCES public.profiles(user_id),
 recipient uuid NOT NULL REFERENCES public.profiles(user_id), body text NOT NULL CHECK(length(trim(body)) BETWEEN 1 AND 2000),
 sent_at timestamptz NOT NULL DEFAULT now(), read_at timestamptz, CHECK(sender<>recipient));
ALTER TABLE public.personal_messages ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.personal_messages FROM PUBLIC,anon,authenticated;
CREATE INDEX IF NOT EXISTS personal_pair ON public.personal_messages(sender,recipient,sent_at DESC);
CREATE INDEX IF NOT EXISTS personal_unread ON public.personal_messages(recipient,sender) WHERE read_at IS NULL;
DROP TRIGGER IF EXISTS ring_personal ON public.personal_messages;
CREATE TRIGGER ring_personal AFTER INSERT ON public.personal_messages FOR EACH ROW EXECUTE FUNCTION public.ring_users('sender','recipient');

CREATE OR REPLACE FUNCTION public.personal_inbox(peer uuid DEFAULT NULL, message text DEFAULT NULL, mark_seen boolean DEFAULT false)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE uid uuid:=auth.uid(); people jsonb; history jsonb;
BEGIN
 PERFORM public.assert_workspace_access();
 IF NOT EXISTS(SELECT FROM public.profiles WHERE user_id=uid AND banned_at IS NULL AND NOT access_revoked AND deactivated_at IS NULL) THEN RAISE EXCEPTION 'Activate a marketplace profile first'; END IF;
 IF peer IS NOT NULL THEN
 IF peer=uid OR public.is_blocked_between(uid,peer) OR NOT EXISTS(
 SELECT FROM public.profiles p WHERE p.user_id=peer AND p.banned_at IS NULL AND NOT p.access_revoked AND p.deactivated_at IS NULL AND p.profile_visibility='public'
 AND (EXISTS(SELECT FROM public.user_roles a JOIN public.user_roles b ON b.user_id=peer AND b.role<>a.role WHERE a.user_id=uid)
 OR EXISTS(SELECT FROM public.personal_messages WHERE (sender,recipient) IN ((uid,peer),(peer,uid)))))
 THEN RAISE EXCEPTION 'This member is unavailable for private messages'; END IF;
 IF message IS NOT NULL THEN
 IF length(trim(message)) NOT BETWEEN 1 AND 2000 THEN RAISE EXCEPTION 'Enter 1–2000 characters'; END IF;
 INSERT INTO public.personal_messages(sender,recipient,body) VALUES(uid,peer,trim(message));
 END IF;
 IF mark_seen THEN UPDATE public.personal_messages SET read_at=now() WHERE sender=peer AND recipient=uid AND read_at IS NULL; END IF;
 SELECT jsonb_agg(to_jsonb(m) ORDER BY m.sent_at,m.id) INTO history FROM
 (SELECT id,sender=uid AS mine,body,sent_at FROM public.personal_messages WHERE (sender,recipient) IN ((uid,peer),(peer,uid)) ORDER BY sent_at DESC,id DESC LIMIT 200) m;
 END IF;
 SELECT jsonb_agg(to_jsonb(t) ORDER BY t.latest DESC NULLS LAST,t.name) INTO people FROM (
 SELECT p.user_id,p.name,max(m.sent_at) latest,count(m.id) FILTER(WHERE m.recipient=uid AND m.read_at IS NULL) unread
 FROM public.profiles p LEFT JOIN public.personal_messages m ON (m.sender,m.recipient) IN ((uid,p.user_id),(p.user_id,uid))
 WHERE p.user_id<>uid AND p.banned_at IS NULL AND NOT p.access_revoked AND p.deactivated_at IS NULL AND p.profile_visibility='public'
 AND NOT public.is_blocked_between(uid,p.user_id)
 AND (m.id IS NOT NULL OR p.user_id=peer OR EXISTS(SELECT FROM public.user_roles r WHERE r.user_id=p.user_id AND r.role<>public.active_role(uid)))
 GROUP BY p.user_id,p.name ORDER BY max(m.sent_at) DESC NULLS LAST,p.name LIMIT 150) t;
 RETURN jsonb_build_object('people',coalesce(people,'[]'),'messages',coalesce(history,'[]'));
END $$;
REVOKE ALL ON FUNCTION public.personal_inbox(uuid,text,boolean) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.personal_inbox(uuid,text,boolean) TO authenticated;
DO $count$
DECLARE def text:=pg_get_functiondef('public.direct_message_unread()'::regprocedure);
BEGIN
 IF position('personal_messages' in def)=0 THEN
 EXECUTE replace(def,'SELECT count(*)::integer FROM public.direct_messages m',
 'SELECT (SELECT count(*)::integer FROM public.personal_messages pm WHERE pm.recipient=auth.uid() AND pm.read_at IS NULL AND NOT public.is_blocked_between(pm.sender,pm.recipient)) + count(*)::integer FROM public.direct_messages m');
 END IF;
END $count$;
NOTIFY pgrst,'reload schema';

-- Support staff can find a member by name or exact email without exporting the directory.
CREATE OR REPLACE FUNCTION public.team_recipients(term text) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF NOT public.team_can('messages') THEN RAISE EXCEPTION 'Staff messaging permission required'; END IF;
 IF length(trim(term))<2 THEN RETURN '[]'; END IF;
 RETURN coalesce((SELECT jsonb_agg(to_jsonb(x)) FROM (SELECT user_id,name FROM public.profiles
 WHERE (position(lower(trim(term)) in lower(name))>0 OR lower(email)=lower(trim(term))) AND user_id<>auth.uid()
 AND deactivated_at IS NULL AND NOT access_revoked ORDER BY name LIMIT 15) x),'[]');
END $$;
REVOKE ALL ON FUNCTION public.team_recipients(text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.team_recipients(text) TO authenticated;

ALTER TABLE public.employees ADD COLUMN IF NOT EXISTS invitation_result text;
ALTER TABLE public.employees ADD COLUMN IF NOT EXISTS invitation_detail text;
ALTER TABLE public.employees ADD COLUMN IF NOT EXISTS invitation_attempt uuid;
ALTER TABLE public.employees ADD COLUMN IF NOT EXISTS invitation_attempt_at timestamptz;
UPDATE public.employees SET invitation_result='unconfirmed', invitation_attempt_at=invited_at
 WHERE status='pending' AND invited_at IS NOT NULL AND invitation_result IS NULL;

-- A request is not evidence that the provider accepted an email.
DO $invite$
DECLARE f text:=pg_get_functiondef('public.manage_employee(text,jsonb)'::regprocedure);
BEGIN
 EXECUTE replace(f,'UPDATE public.employees SET invited_at=now() WHERE id=e.id RETURNING * INTO e;',
 'IF e.invitation_result=''requesting'' AND e.invitation_attempt_at>now()-interval ''90 seconds'' THEN RAISE EXCEPTION ''Invitation already in progress''; END IF;
 UPDATE public.employees SET invitation_result=''requesting'',invitation_attempt=gen_random_uuid(),invitation_attempt_at=now(),invitation_detail=NULL WHERE id=e.id RETURNING * INTO e;');
END $invite$;
CREATE OR REPLACE FUNCTION public.employee_delivery_result(employee_id uuid,attempt uuid,outcome text,detail text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF outcome NOT IN ('accepted','failed','provisioned') THEN RAISE EXCEPTION 'Invalid status'; END IF;
 UPDATE public.employees SET invitation_result=outcome,invitation_detail=left(detail,240),
 invited_at=CASE WHEN outcome='accepted' THEN now() ELSE invited_at END
 WHERE id=employee_id AND invitation_attempt=attempt AND status='pending'
 AND invitation_result IN ('requesting','provisioned');
 IF NOT FOUND THEN RAISE EXCEPTION 'Invitation no longer current'; END IF;
END $$;
REVOKE ALL ON FUNCTION public.employee_delivery_result(uuid,uuid,text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.employee_delivery_result(uuid,uuid,text,text) TO service_role;
NOTIFY pgrst,'reload schema';