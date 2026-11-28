CREATE TYPE public.team_role AS ENUM ('super_admin','support','verifier','moderator');
CREATE TABLE public.user_team_roles (
  user_id uuid PRIMARY KEY,
  team_role public.team_role NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid
);
GRANT SELECT ON public.user_team_roles TO authenticated;
GRANT ALL ON public.user_team_roles TO service_role;
ALTER TABLE public.user_team_roles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Read own team role" ON public.user_team_roles FOR SELECT TO authenticated USING (user_id=(SELECT auth.uid()));
INSERT INTO public.user_team_roles(user_id,team_role)
SELECT u.id,'super_admin'::public.team_role FROM auth.users u JOIN public.admin_emails a ON lower(a.email)=lower(u.email)
ON CONFLICT (user_id) DO NOTHING;
CREATE OR REPLACE FUNCTION public.current_team_role() RETURNS public.team_role LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT team_role FROM public.user_team_roles WHERE user_id=(SELECT auth.uid());
$$;
CREATE OR REPLACE FUNCTION public.is_admin() RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT EXISTS(SELECT 1 FROM public.user_team_roles WHERE user_id=(SELECT auth.uid()));
$$;
CREATE OR REPLACE FUNCTION public.is_super_admin() RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT EXISTS(SELECT 1 FROM public.user_team_roles WHERE user_id=(SELECT auth.uid()) AND team_role='super_admin');
$$;
REVOKE ALL ON FUNCTION public.current_team_role() FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.current_team_role() TO authenticated,service_role;
REVOKE ALL ON FUNCTION public.is_super_admin() FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.is_super_admin() TO authenticated,service_role;
CREATE OR REPLACE FUNCTION public.admin_set_team_role(_user_id uuid,_team_role public.team_role DEFAULT NULL) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 -- Serialize changes so concurrent demotions cannot bypass access checks.
 PERFORM pg_advisory_xact_lock(873210);
 IF NOT public.is_super_admin() THEN RAISE EXCEPTION 'Super-admins only'; END IF;
 IF NOT EXISTS(SELECT 1 FROM auth.users WHERE id=_user_id) THEN RAISE EXCEPTION 'Account not found'; END IF;
 IF _user_id=(SELECT auth.uid()) AND _team_role IS DISTINCT FROM 'super_admin'::public.team_role THEN
   RAISE EXCEPTION 'You cannot remove your own super-admin access';
 END IF;
 IF _team_role IS NULL THEN
   DELETE FROM public.user_team_roles WHERE user_id=_user_id;
 ELSE
   INSERT INTO public.user_team_roles(user_id,team_role,updated_by) VALUES(_user_id,_team_role,(SELECT auth.uid()))
   ON CONFLICT(user_id) DO UPDATE SET team_role=excluded.team_role,updated_by=excluded.updated_by,updated_at=now();
 END IF;
END;
$$;
REVOKE ALL ON FUNCTION public.admin_set_team_role(uuid,public.team_role) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.admin_set_team_role(uuid,public.team_role) TO authenticated,service_role;
CREATE OR REPLACE FUNCTION public.admin_set_admin(_user_id uuid,_make_admin boolean) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 RAISE EXCEPTION 'Use super-admin team role management instead';
END;
$$;
COMMENT ON TABLE public.admin_emails IS 'DEPRECATED: access now uses public.user_team_roles; retained only as historical bootstrap evidence.';
CREATE OR REPLACE FUNCTION public.admin_users(_search text DEFAULT '',_role text DEFAULT 'all',_verification text DEFAULT 'all',_sort text DEFAULT 'newest',_page integer DEFAULT 0,_export boolean DEFAULT false)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE _result jsonb;
BEGIN
 IF NOT public.is_admin() THEN RAISE EXCEPTION 'Admins only'; END IF;
 IF _role NOT IN ('all','client','worker') OR _verification NOT IN ('all','unverified','pending','verified') OR _sort NOT IN ('newest','oldest','role','verification','rating') THEN RAISE EXCEPTION 'Invalid user filters'; END IF;
 WITH accounts AS (
 SELECT u.id AS user_id,coalesce(p.name,'') AS name,coalesce(u.email,p.email,'') AS email,r.role,t.team_role,
 coalesce(p.verification_status::text,'unverified') AS verification_status,
 CASE WHEN r.role='worker' THEN p.worker_stage ELSE NULL END AS worker_stage,
 coalesce(p.rating_avg,0) AS rating_avg,u.created_at
 FROM auth.users u LEFT JOIN public.profiles p ON p.user_id=u.id
 LEFT JOIN public.user_roles r ON r.user_id=u.id LEFT JOIN public.user_team_roles t ON t.user_id=u.id
 ), filtered AS (
 SELECT * FROM accounts WHERE (_search IS NULL OR _search='' OR position(lower(trim(_search)) in lower(name||' '||email))>0)
 AND (_role='all' OR role::text=_role) AND (_verification='all' OR verification_status=_verification)
 ), ordered AS (
 SELECT *,row_number() OVER(ORDER BY
 CASE WHEN _sort='oldest' THEN created_at END ASC,
 CASE WHEN _sort='role' THEN role::text END ASC,
 CASE WHEN _sort='verification' THEN verification_status END ASC,
 CASE WHEN _sort='rating' THEN rating_avg END DESC,
 created_at DESC,user_id) AS ordinal FROM filtered
 ), selected AS (
 SELECT * FROM ordered ORDER BY ordinal LIMIT CASE WHEN _export THEN NULL ELSE 25 END
 OFFSET CASE WHEN _export THEN 0 ELSE greatest(coalesce(_page,0),0)*25 END
 )
 SELECT jsonb_build_object('total',(SELECT count(*) FROM filtered),'users',coalesce((SELECT jsonb_agg(to_jsonb(s)-'ordinal' ORDER BY ordinal) FROM selected s),'[]'::jsonb),'can_manage_team',public.is_super_admin()) INTO _result;
 RETURN _result;
END;
$$;
REVOKE ALL ON FUNCTION public.admin_users(text,text,text,text,integer,boolean) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.admin_users(text,text,text,text,integer,boolean) TO authenticated,service_role;
CREATE OR REPLACE FUNCTION public.admin_user_list(_search text,_page integer) RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT public.admin_users(_search,'all','all','newest',_page,false);
$$;