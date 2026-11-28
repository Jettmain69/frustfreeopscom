INSERT INTO public.admin_emails(email) SELECT 'kavijoshi2004@gmail.com' WHERE NOT EXISTS (SELECT 1 FROM public.admin_emails WHERE lower(email)='kavijoshi2004@gmail.com');

CREATE OR REPLACE FUNCTION public.admin_user_list(_search text, _page integer)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO '' AS $$
DECLARE _q text := '%' || lower(coalesce(trim(_search),'')) || '%'; _res jsonb;
BEGIN
  IF NOT public.is_admin() THEN RAISE EXCEPTION 'Admins only'; END IF;
  SELECT jsonb_build_object(
    'total', (SELECT count(*) FROM public.profiles p WHERE lower(p.name) LIKE _q OR lower(p.email) LIKE _q),
    'users', coalesce((SELECT jsonb_agg(u) FROM (
      SELECT p.user_id, p.name, p.email, p.created_at,
        (SELECT r.role FROM public.user_roles r WHERE r.user_id=p.user_id LIMIT 1) AS role,
        EXISTS (SELECT 1 FROM public.admin_emails a WHERE lower(a.email)=lower(p.email)) AS is_admin
      FROM public.profiles p WHERE lower(p.name) LIKE _q OR lower(p.email) LIKE _q
      ORDER BY p.created_at DESC LIMIT 25 OFFSET greatest(coalesce(_page,0),0)*25) u), '[]'::jsonb)
  ) INTO _res;
  RETURN _res;
END; $$;

CREATE OR REPLACE FUNCTION public.admin_set_user_role(_user_id uuid, _role public.app_role)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
BEGIN
  IF NOT public.is_admin() THEN RAISE EXCEPTION 'Admins only'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE user_id=_user_id) THEN RAISE EXCEPTION 'User not found'; END IF;
  DELETE FROM public.user_roles WHERE user_id=_user_id AND role<>_role;
  INSERT INTO public.user_roles(user_id, role) SELECT _user_id, _role WHERE NOT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id=_user_id AND role=_role);
END; $$;

CREATE OR REPLACE FUNCTION public.admin_set_admin(_user_id uuid, _make_admin boolean)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE _email text;
BEGIN
  IF NOT public.is_admin() THEN RAISE EXCEPTION 'Admins only'; END IF;
  SELECT email INTO _email FROM public.profiles WHERE user_id=_user_id;
  IF _email IS NULL THEN RAISE EXCEPTION 'User not found'; END IF;
  IF _make_admin THEN
    INSERT INTO public.admin_emails(email) SELECT lower(_email) WHERE NOT EXISTS (SELECT 1 FROM public.admin_emails WHERE lower(email)=lower(_email));
  ELSE
    IF lower(_email)=lower(coalesce((SELECT auth.jwt())->>'email','')) THEN RAISE EXCEPTION 'You cannot remove your own admin access'; END IF;
    DELETE FROM public.admin_emails WHERE lower(email)=lower(_email);
  END IF;
END; $$;

REVOKE ALL ON FUNCTION public.admin_user_list(text,integer), public.admin_set_user_role(uuid,public.app_role), public.admin_set_admin(uuid,boolean) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.admin_user_list(text,integer), public.admin_set_user_role(uuid,public.app_role), public.admin_set_admin(uuid,boolean) TO authenticated;