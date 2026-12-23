-- Check card-removal eligibility before making a provider call.
CREATE FUNCTION public.check_payment_method_removal() RETURNS void LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE uid uuid:=(SELECT auth.uid());
BEGIN
 PERFORM public.assert_workspace_access();
 IF EXISTS(SELECT 1 FROM public.profiles WHERE user_id=uid AND plan='pro' AND whop_membership_id IS NOT NULL) THEN RAISE EXCEPTION 'Keep a payment method for your active subscription, or cancel the subscription and wait for it to end first.'; END IF;
 IF EXISTS(SELECT 1 FROM public.tasks t WHERE t.client_id=uid AND t.pricing_type='hourly' AND (t.status::text IN ('open','locked','submitted','agreement_pending') OR (t.hours_approved_at IS NOT NULL AND t.hourly_charge_status IS DISTINCT FROM 'paid' AND t.status::text NOT IN ('cancelled','taken_down','declined')))) THEN RAISE EXCEPTION 'Your saved card is still needed for an hourly project. Finish or cancel that project first.'; END IF;
END $$;
REVOKE ALL ON FUNCTION public.check_payment_method_removal() FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.check_payment_method_removal() TO authenticated,service_role;
-- This is a supported owner action, but cannot retire a card still needed for an active obligation.
DO $$ DECLARE def text; BEGIN
 SELECT pg_get_functiondef('public.account_settings(text,jsonb)'::regprocedure) INTO def;
 def:=replace(def, '  ELSIF action = ''remove_payment_method'' THEN', '  ELSIF action = ''remove_payment_method'' THEN
    PERFORM public.check_payment_method_removal();');
 EXECUTE def;
END $$;

-- Restricted profiles can still post public projects, but their identity is only shown to existing participants or staff.
DO $$ DECLARE def text; BEGIN
 SELECT pg_get_functiondef('public.open_task_board(boolean)'::regprocedure) INTO def;
 def:=replace(def, '''client_name'',coalesce(nullif(btrim(p.name),''''),''Client'')', '''client_name'',CASE WHEN p.profile_visibility=''public'' OR p.user_id=uid OR public.is_admin() OR public.members_connected(uid,p.user_id) THEN coalesce(nullif(btrim(p.name),''''),''Client'') ELSE ''Client'' END');
 def:=replace(def, '''client_avatar_url'',p.avatar_url', '''client_avatar_url'',CASE WHEN p.profile_visibility=''public'' OR p.user_id=uid OR public.is_admin() OR public.members_connected(uid,p.user_id) THEN p.avatar_url END');
 EXECUTE def;
 SELECT pg_get_functiondef('public.connecting_overview()'::regprocedure) INTO def;
 def:=replace(def, '''client_name'',coalesce(nullif(btrim(p.name),''''),''Client'')', '''client_name'',CASE WHEN p.profile_visibility=''public'' OR p.user_id=uid OR public.is_admin() OR public.members_connected(uid,p.user_id) THEN coalesce(nullif(btrim(p.name),''''),''Client'') ELSE ''Client'' END');
 EXECUTE def;
 SELECT pg_get_functiondef('public.quote_center()'::regprocedure) INTO def;
 def:=replace(def, '''client_name'',coalesce(nullif(btrim(p.name),''''),''Client'')', '''client_name'',CASE WHEN p.profile_visibility=''public'' OR p.user_id=uid OR public.is_admin() OR public.members_connected(uid,p.user_id) THEN coalesce(nullif(btrim(p.name),''''),''Client'') ELSE ''Client'' END');
 def:=replace(def, '''client_avatar_url'',p.avatar_url', '''client_avatar_url'',CASE WHEN p.profile_visibility=''public'' OR p.user_id=uid OR public.is_admin() OR public.members_connected(uid,p.user_id) THEN p.avatar_url END');
 EXECUTE def;
END $$;
NOTIFY pgrst,'reload schema';
