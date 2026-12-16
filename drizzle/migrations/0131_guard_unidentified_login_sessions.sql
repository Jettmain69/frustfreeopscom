CREATE OR REPLACE FUNCTION public.revoke_login_session(_session_id uuid)
RETURNS boolean
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  _current_session uuid := NULLIF((SELECT auth.jwt()) ->> 'session_id', '')::uuid;
BEGIN
  IF (SELECT auth.uid()) IS NULL THEN
    RAISE EXCEPTION 'Sign in to manage devices' USING ERRCODE = '42501';
  END IF;
  IF _current_session IS NULL THEN
    RAISE EXCEPTION 'Sign in again to manage individual devices' USING ERRCODE = '42501';
  END IF;
  IF _session_id = _current_session THEN
    RAISE EXCEPTION 'Use Sign out to log out of this device' USING ERRCODE = '42501';
  END IF;

  DELETE FROM auth.sessions
  WHERE id = _session_id
    AND user_id = (SELECT auth.uid());
  RETURN FOUND;
END;
$$;

REVOKE ALL ON FUNCTION public.revoke_login_session(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.revoke_login_session(uuid) TO authenticated, service_role;