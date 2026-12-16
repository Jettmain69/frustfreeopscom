CREATE OR REPLACE FUNCTION public.my_login_sessions()
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT COALESCE(jsonb_agg(
    jsonb_build_object(
      'id', s.id,
      'created_at', s.created_at,
      'last_active_at', COALESCE(s.refreshed_at, s.updated_at, s.created_at),
      'user_agent', s.user_agent,
      'is_current', s.id = NULLIF((SELECT auth.jwt()) ->> 'session_id', '')::uuid
    ) ORDER BY
      (s.id = NULLIF((SELECT auth.jwt()) ->> 'session_id', '')::uuid) DESC,
      s.created_at DESC
  ), '[]'::jsonb)
  FROM auth.sessions s
  WHERE s.user_id = (SELECT auth.uid())
    AND (s.not_after IS NULL OR s.not_after > now());
$$;

CREATE OR REPLACE FUNCTION public.revoke_login_session(_session_id uuid)
RETURNS boolean
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF (SELECT auth.uid()) IS NULL THEN
    RAISE EXCEPTION 'Sign in to manage devices' USING ERRCODE = '42501';
  END IF;
  IF _session_id = NULLIF((SELECT auth.jwt()) ->> 'session_id', '')::uuid THEN
    RAISE EXCEPTION 'Use Sign out to log out of this device' USING ERRCODE = '42501';
  END IF;

  DELETE FROM auth.sessions
  WHERE id = _session_id
    AND user_id = (SELECT auth.uid());
  RETURN FOUND;
END;
$$;

REVOKE ALL ON FUNCTION public.my_login_sessions() FROM public, anon;
REVOKE ALL ON FUNCTION public.revoke_login_session(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.my_login_sessions() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.revoke_login_session(uuid) TO authenticated, service_role;