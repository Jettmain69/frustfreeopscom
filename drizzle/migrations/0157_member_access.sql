-- Edge Functions call this with the member's bearer token, before using service privileges.
CREATE FUNCTION public.member_access() RETURNS boolean LANGUAGE sql SECURITY DEFINER STABLE SET search_path='' AS $$
 SELECT EXISTS(SELECT FROM public.profiles p WHERE user_id=auth.uid() AND NOT access_revoked AND banned_at IS NULL)
 AND NOT EXISTS(SELECT FROM public.member_settings WHERE user_id=auth.uid() AND paused_at IS NOT NULL)
 AND EXISTS(SELECT FROM auth.sessions WHERE user_id=auth.uid() AND id=(auth.jwt()->>'session_id')::uuid AND (not_after IS NULL OR not_after>now()))
$$;
REVOKE ALL ON FUNCTION public.member_access() FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.member_access() TO authenticated;
-- Storage policies are outside PostgREST. Add a restrictive policy without widening existing bucket grants.
CREATE POLICY live_member_session ON storage.objects AS RESTRICTIVE FOR ALL TO authenticated
 USING(public.member_access()) WITH CHECK(public.member_access());

ALTER TABLE public.client_payment_methods ADD COLUMN environment text CHECK(environment IN ('live','sandbox'));
-- Older links lack a trustworthy mode. Require a new setup before removal.
CREATE FUNCTION public.removed_client_method(member uuid, method text, mode text) RETURNS boolean
 LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 PERFORM 1 FROM public.profiles WHERE user_id=member FOR UPDATE;
 DELETE FROM public.client_payment_methods WHERE user_id=member AND whop_payment_method_id=method AND environment=mode AND mode=public.whop_mode();
 IF NOT FOUND THEN RETURN false; END IF;
 PERFORM public.confirm_payment_method_internal(member,false);
 RETURN true;
END $$;
REVOKE ALL ON FUNCTION public.removed_client_method(uuid,text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.removed_client_method(uuid,text,text) TO service_role;
NOTIFY pgrst,'reload schema';
GRANT EXECUTE ON FUNCTION public.member_alert_allowed(uuid,text,text,boolean) TO service_role;
CREATE FUNCTION public.my_alert_flags() RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT jsonb_build_object('messages', public.member_alert_allowed(auth.uid(),'direct',null,false),
  'projects', public.member_alert_allowed(auth.uid(),'task','project_opened',false))
$$;
REVOKE ALL ON FUNCTION public.my_alert_flags() FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.my_alert_flags() TO authenticated;
NOTIFY pgrst,'reload schema';
