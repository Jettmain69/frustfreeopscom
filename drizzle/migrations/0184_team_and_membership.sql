ALTER TYPE public.team_role ADD VALUE IF NOT EXISTS 'admin';
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS main_role public.app_role;
-- Only trust a unique first assignment made in the signup transaction.
-- Metadata can corroborate it but is editable afterwards and cannot stand alone.
WITH first_roles AS (
 SELECT r.user_id,r.role,r.created_at,rank() OVER(PARTITION BY user_id ORDER BY created_at) AS pos,
 count(*) OVER(PARTITION BY user_id,created_at) AS ties FROM public.user_roles r
)
UPDATE public.profiles p SET main_role=r.role FROM first_roles r JOIN auth.users u ON u.id=r.user_id
WHERE p.user_id=r.user_id AND p.main_role IS NULL AND r.pos=1 AND r.ties=1
 AND abs(extract(epoch FROM r.created_at-u.created_at))<5
 AND coalesce(nullif(u.raw_user_meta_data->>'role',''),r.role::text)=r.role::text
 AND NOT EXISTS(SELECT FROM public.founding_members f WHERE f.user_id=p.user_id AND f.role<>r.role)
 AND NOT EXISTS(SELECT FROM pg_trigger WHERE tgname='immutable_registration' AND tgrelid='public.profiles'::regclass);
CREATE INDEX IF NOT EXISTS profiles_original_role ON public.profiles(main_role);
CREATE OR REPLACE FUNCTION public.freeze_registration() RETURNS trigger LANGUAGE plpgsql SET search_path='' AS $$
BEGIN
 IF NEW.main_role IS DISTINCT FROM OLD.main_role THEN RAISE EXCEPTION 'Main role is permanent'; END IF;
 RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS immutable_registration ON public.profiles;
CREATE TRIGGER immutable_registration BEFORE UPDATE ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.freeze_registration();
CREATE OR REPLACE FUNCTION public.founding_role_for(_user uuid) RETURNS public.app_role LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT main_role FROM public.profiles WHERE user_id=_user
$$;

CREATE TABLE IF NOT EXISTS public.employees(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid UNIQUE, email text NOT NULL UNIQUE CHECK(email=lower(email)),
 full_name text NOT NULL CHECK(length(trim(full_name)) BETWEEN 1 AND 150),department text CHECK(length(department)<=120),
 assignment public.team_role NOT NULL, linked boolean NOT NULL DEFAULT false,
 status text NOT NULL CHECK(status IN ('pending','active','suspended','removed','revoked')),
 invited_at timestamptz, revoked_at timestamptz, created_by uuid DEFAULT auth.uid()
);
CREATE TABLE IF NOT EXISTS public.employee_events(
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,actor uuid,employee uuid,occurred_at timestamptz DEFAULT clock_timestamp(),
 previous jsonb,updated jsonb
);
ALTER TABLE public.employees ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.employee_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.employees,public.employee_events FROM PUBLIC,anon,authenticated;
INSERT INTO public.employees(user_id,email,full_name,assignment,linked,status)
SELECT u.id,lower(u.email),coalesce(nullif(trim(p.name),''),u.email),t.team_role,p.user_id IS NOT NULL,'active'
FROM public.user_team_roles t JOIN auth.users u ON u.id=t.user_id LEFT JOIN public.profiles p ON p.user_id=t.user_id
ON CONFLICT(user_id) DO NOTHING;
-- A disabled employee remains an employee identity even after role removal.
CREATE OR REPLACE FUNCTION public.guard_employee_marketplace() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF EXISTS(SELECT FROM public.employees WHERE user_id=NEW.user_id AND NOT linked) THEN
   RAISE EXCEPTION 'Employee identities cannot join the marketplace';
 END IF;
 RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS no_staff_profile ON public.profiles;
CREATE TRIGGER no_staff_profile BEFORE INSERT OR UPDATE OF user_id ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.guard_employee_marketplace();
DROP TRIGGER IF EXISTS no_staff_role ON public.user_roles;
CREATE TRIGGER no_staff_role BEFORE INSERT OR UPDATE OF user_id ON public.user_roles FOR EACH ROW EXECUTE FUNCTION public.guard_employee_marketplace();


CREATE OR REPLACE FUNCTION public.current_team_role() RETURNS public.team_role LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT t.team_role FROM public.user_team_roles t LEFT JOIN public.employees e USING(user_id)
 WHERE t.user_id=auth.uid()
 AND NOT EXISTS(SELECT FROM public.profiles p WHERE p.user_id=t.user_id AND (p.access_revoked OR p.banned_at IS NOT NULL OR p.deactivated_at IS NOT NULL))
 AND (e.id IS NULL OR e.status='active')
 AND (e.revoked_at IS NULL OR EXISTS(SELECT FROM auth.sessions s WHERE s.user_id=t.user_id
 AND s.id=(auth.jwt()->>'session_id')::uuid AND s.created_at>e.revoked_at))
 AND (NOT EXISTS(SELECT FROM auth.mfa_factors m WHERE m.user_id=t.user_id AND m.status='verified') OR auth.jwt()->>'aal'='aal2')
$$;
CREATE OR REPLACE FUNCTION public.is_admin() RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT public.current_team_role() IS NOT NULL
$$;
CREATE OR REPLACE FUNCTION public.is_super_admin() RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT coalesce(public.current_team_role()='super_admin',false)
$$;
CREATE OR REPLACE FUNCTION public.is_finance_admin() RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT coalesce(public.current_team_role()::text IN ('super_admin','finance'),false)
$$;
-- Only the audited employee workflow may assign staff permissions.
REVOKE EXECUTE ON FUNCTION public.admin_set_team_role(uuid,public.team_role) FROM PUBLIC,anon,authenticated;

CREATE OR REPLACE FUNCTION public.employee_sync() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 INSERT INTO public.employee_events(actor,employee,previous,updated) VALUES(auth.uid(),NEW.id,to_jsonb(OLD),to_jsonb(NEW));
 IF NEW.status='active' THEN
   INSERT INTO public.user_team_roles(user_id,team_role,updated_by) VALUES(NEW.user_id,NEW.assignment,auth.uid())
   ON CONFLICT(user_id) DO UPDATE SET team_role=excluded.team_role,updated_by=excluded.updated_by,updated_at=now();
 ELSIF OLD.status='active' THEN
   DELETE FROM public.user_team_roles WHERE user_id=NEW.user_id;
 END IF;
 RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS employee_sync ON public.employees;
CREATE TRIGGER employee_sync AFTER INSERT OR UPDATE ON public.employees FOR EACH ROW EXECUTE FUNCTION public.employee_sync();

CREATE OR REPLACE FUNCTION public.finish_employee_setup() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF NEW.encrypted_password IS DISTINCT FROM OLD.encrypted_password AND length(NEW.encrypted_password)>0 THEN
 UPDATE public.employees SET status='active' WHERE user_id=NEW.id AND status='pending' AND NOT linked
 AND invited_at IS NOT NULL AND email=lower(NEW.email) AND NEW.email_confirmed_at IS NOT NULL;
 END IF;
 RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS employee_password ON auth.users;
CREATE TRIGGER employee_password AFTER UPDATE OF encrypted_password ON auth.users FOR EACH ROW EXECUTE FUNCTION public.finish_employee_setup();

CREATE OR REPLACE FUNCTION public.manage_employee(op text, payload jsonb DEFAULT '{}') RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE e public.employees; address text:=lower(trim(payload->>'email')); target uuid; requested public.team_role:=(payload->>'assignment')::public.team_role;
BEGIN
 PERFORM pg_advisory_xact_lock(873210);
 IF NOT public.is_super_admin() THEN RAISE EXCEPTION 'Super Admin required'; END IF;
 IF op='list' THEN
 RETURN coalesce((SELECT jsonb_agg(to_jsonb(x)||jsonb_build_object('last_login',u.last_sign_in_at) ORDER BY x.full_name)
 FROM public.employees x LEFT JOIN auth.users u ON u.id=x.user_id),'[]');
 END IF;
 IF op IN ('add','link') THEN
 IF address IS NULL OR address !~ '^[^ @]+@[^ @]+[.][^ @]+$' THEN RAISE EXCEPTION 'Enter a company email'; END IF;
 SELECT id INTO target FROM auth.users WHERE lower(email)=address;
 IF op='add' AND target IS NOT NULL THEN RAISE EXCEPTION 'Existing account. Confirm linking separately.'; END IF;
 IF op='link' AND (target IS NULL OR target=auth.uid() OR NOT EXISTS(SELECT FROM public.profiles p JOIN auth.users u ON p.user_id=u.id WHERE u.id=target AND u.email_confirmed_at IS NOT NULL AND NOT p.access_revoked AND p.banned_at IS NULL AND p.deactivated_at IS NULL)) THEN RAISE EXCEPTION 'A verified active marketplace account is required'; END IF;
 IF EXISTS(SELECT FROM public.user_team_roles WHERE user_id=target) THEN RAISE EXCEPTION 'Already assigned'; END IF;
 INSERT INTO public.employees(email,user_id,full_name,department,assignment,linked,status)
 VALUES(address,target,trim(payload->>'full_name'),payload->>'department',requested,op='link',CASE WHEN op='link' THEN 'active' ELSE 'pending' END) RETURNING * INTO e;
 RETURN to_jsonb(e);
 END IF;
 SELECT * INTO e FROM public.employees WHERE id=(payload->>'id')::uuid FOR UPDATE;
 IF NOT FOUND OR e.user_id=auth.uid() OR EXISTS(SELECT FROM public.platform_owner WHERE user_id=e.user_id) THEN RAISE EXCEPTION 'Protected or missing account'; END IF;
 IF e.status='active' AND e.assignment='super_admin' AND NOT EXISTS(SELECT FROM public.user_team_roles WHERE user_id<>e.user_id AND team_role='super_admin') THEN RAISE EXCEPTION 'Last Super Admin'; END IF;
 IF op='edit' AND e.status IN ('active','pending','suspended') THEN
 UPDATE public.employees SET full_name=trim(payload->>'full_name'),department=payload->>'department',assignment=requested WHERE id=e.id;
 ELSIF op='invite' AND e.status='pending' THEN
 UPDATE public.employees SET invited_at=now() WHERE id=e.id RETURNING * INTO e;
 ELSIF op='reactivate' AND e.status='suspended' THEN
 IF NOT EXISTS(SELECT FROM auth.users WHERE id=e.user_id AND lower(email)=e.email) THEN RAISE EXCEPTION 'Employee email has changed. Verify identity before reactivation.'; END IF;
 UPDATE public.employees SET status='active' WHERE id=e.id;
 ELSIF (op='suspend' AND e.status='active') OR (op='remove' AND e.status IN ('active','suspended')) OR (op='revoke' AND e.status='pending') THEN
 UPDATE public.employees SET status=CASE op WHEN 'remove' THEN 'removed' WHEN 'revoke' THEN 'revoked' ELSE 'suspended' END,revoked_at=clock_timestamp() WHERE id=e.id;
 IF NOT e.linked THEN DELETE FROM auth.sessions WHERE user_id=e.user_id; END IF;
 ELSE RAISE EXCEPTION 'Invalid employee transition'; END IF;
 RETURN to_jsonb(e);
END $$;
REVOKE ALL ON FUNCTION public.manage_employee(text,jsonb) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.manage_employee(text,jsonb) TO authenticated;

CREATE OR REPLACE FUNCTION public.create_account_profile_and_role()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $function$
DECLARE
 selected_role public.app_role;
 selected_name text;
 selected_country text;
 selected_state text;
 categories text[] := '{}';
 skill_tags text[] := '{}';
BEGIN
 -- Only the provider admin API can write app metadata. Never trust user metadata.
 IF NEW.raw_app_meta_data->>'account_kind'='employee' THEN
   UPDATE public.employees SET user_id=NEW.id
   WHERE id=(NEW.raw_app_meta_data->>'employee_id')::uuid AND email=lower(NEW.email)
     AND status='pending' AND user_id IS NULL AND NOT linked;
   IF NOT FOUND THEN RAISE EXCEPTION 'Invalid employee reservation'; END IF;
   RETURN NEW;
 END IF;
 IF NEW.raw_user_meta_data -> 'agreed_to_terms' IS DISTINCT FROM 'true'::jsonb THEN RAISE EXCEPTION 'You must agree to the Terms of Service and Privacy Policy to create an account'; END IF;
 selected_name := NULLIF(BTRIM(COALESCE(NEW.raw_user_meta_data ->> 'name', '')), '');
 IF selected_name IS NULL THEN RAISE EXCEPTION 'A name is required to create an account'; END IF;
 IF NULLIF(BTRIM(COALESCE(NEW.email, '')), '') IS NULL THEN RAISE EXCEPTION 'An email address is required to create an account'; END IF;
 selected_role := NULLIF(NEW.raw_user_meta_data ->> 'role', '')::public.app_role;
 IF selected_role IS NULL OR selected_role NOT IN ('client'::public.app_role, 'worker'::public.app_role) THEN RAISE EXCEPTION 'Choose a valid account type'; END IF;
 selected_country := UPPER(NULLIF(BTRIM(COALESCE(NEW.raw_user_meta_data ->> 'country', '')), ''));
 IF selected_country IS NULL OR NOT (selected_country = ANY(string_to_array('AD AE AF AG AL AM AO AR AT AU AZ BA BB BD BE BF BG BH BI BJ BN BO BR BS BT BW BY BZ CA CD CF CG CH CI CL CM CN CO CR CU CV CY CZ DE DJ DK DM DO DZ EC EE EG ER ES ET FI FJ FM FR GA GB GD GE GH GM GN GQ GR GT GW GY HK HN HR HT HU ID IE IL IN IQ IR IS IT JM JO JP KE KG KH KI KM KN KP KR KW KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MG MH MK ML MM MN MO MR MT MU MV MW MX MY MZ NA NE NG NI NL NO NP NR NZ OM PA PE PG PH PK PL PR PS PT PW PY QA RO RS RU RW SA SB SC SD SE SG SI SK SL SM SN SO SR SS ST SV SY SZ TD TG TH TJ TL TM TN TO TR TT TV TW TZ UA UG US UY UZ VA VC VE VN VU WS XK YE ZA ZM ZW', ' '))) THEN RAISE EXCEPTION 'Select a valid country to create an account'; END IF;
 selected_state := NULLIF(BTRIM(COALESCE(NEW.raw_user_meta_data ->> 'state', '')), '');
 IF NOT public.valid_registration_state(selected_country, selected_state) THEN RAISE EXCEPTION 'Select a valid state for your country to create an account'; END IF;
 IF jsonb_typeof(NEW.raw_user_meta_data -> 'work_categories') = 'array' THEN
 SELECT COALESCE(array_agg(DISTINCT value), '{}') INTO categories FROM jsonb_array_elements_text(NEW.raw_user_meta_data -> 'work_categories') WHERE value IN ('Data Entry','Customer Support','Research','Content Writing','Design','Virtual Assistance','Social Media','Translation','Other');
 END IF;
 IF selected_role = 'worker'::public.app_role AND jsonb_typeof(NEW.raw_user_meta_data -> 'skills') = 'array' THEN
 SELECT COALESCE(array_agg(DISTINCT BTRIM(value)), '{}') INTO skill_tags FROM jsonb_array_elements_text(NEW.raw_user_meta_data -> 'skills') WHERE BTRIM(value) <> '';
 END IF;
 INSERT INTO public.profiles (user_id, main_role, name, email, phone, work_categories, skills, other_tasks, country, state, agreed_to_terms, agreed_at)
 VALUES (NEW.id, selected_role, selected_name, NEW.email, NULLIF(BTRIM(COALESCE(NEW.raw_user_meta_data ->> 'phone', '')), ''), categories, skill_tags,
 CASE WHEN selected_role = 'worker'::public.app_role THEN NULLIF(BTRIM(COALESCE(NEW.raw_user_meta_data ->> 'other_tasks', '')), '') ELSE NULL END, selected_country, selected_state, true, statement_timestamp());
 INSERT INTO public.user_roles (user_id, role) VALUES (NEW.id, selected_role);
 RETURN NEW;
END;
$function$;
CREATE OR REPLACE FUNCTION public.community_stats() RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO '' AS $$
  WITH ok AS MATERIALIZED (
    SELECT p.user_id FROM public.profiles p JOIN auth.users u ON u.id = p.user_id
    WHERE u.email_confirmed_at IS NOT NULL AND p.banned_at IS NULL AND NOT coalesce(p.access_revoked, false)
      AND NOT EXISTS (SELECT 1 FROM public.user_team_roles s WHERE s.user_id = p.user_id)
      AND NOT EXISTS (SELECT 1 FROM public.community_exclusions x WHERE x.user_id = p.user_id)),
  f AS (SELECT coalesce(max(k.last_assigned_number) FILTER (WHERE k.role = 'client'), 0) AS c, coalesce(max(k.last_assigned_number) FILTER (WHERE k.role = 'worker'), 0) AS w FROM public.founding_membership_counters k)
  SELECT jsonb_build_object(
    'clients', (SELECT count(DISTINCT r.user_id)::int FROM public.profiles r JOIN ok ON ok.user_id = r.user_id WHERE r.main_role = 'client'),
    'freelancers', (SELECT count(DISTINCT r.user_id)::int FROM public.profiles r JOIN ok ON ok.user_id = r.user_id WHERE r.main_role = 'worker'),
    'projects', (SELECT count(*)::int FROM public.tasks t WHERE t.status::text = 'approved' AND t.paid_at IS NOT NULL AND t.locked_by IS NOT NULL AND t.locked_by <> t.client_id
      AND EXISTS (SELECT 1 FROM ok WHERE ok.user_id = t.client_id) AND EXISTS (SELECT 1 FROM ok WHERE ok.user_id = t.locked_by)),
    'campaign', jsonb_build_object('active', s.enabled AND s.completed_at IS NULL, 'client_cap', s.client_cap, 'worker_cap', s.worker_cap, 'client_awarded', least(f.c, s.client_cap), 'worker_awarded', least(f.w, s.worker_cap)))
  FROM public.founding_settings s, f
$$;
CREATE OR REPLACE FUNCTION public.member_directory(_search text DEFAULT ''::text, _role text DEFAULT 'all'::text, _verification text DEFAULT 'all'::text, _sort text DEFAULT 'newest'::text, _page integer DEFAULT 0, _export boolean DEFAULT false, _main text DEFAULT 'all', _plan text DEFAULT 'all', _status text DEFAULT 'all')
 RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO ''
AS $function$
DECLARE _result jsonb;
BEGIN
 IF NOT public.is_admin() THEN RAISE EXCEPTION 'Admins only'; END IF;
 IF _role NOT IN ('all','client','worker') OR _verification NOT IN ('all','unverified','pending','verified') OR _sort NOT IN ('newest','oldest','role','verification','rating') THEN RAISE EXCEPTION 'Invalid user filters'; END IF;
 WITH accounts AS (
 SELECT u.id AS user_id,coalesce(p.name,'') AS name,coalesce(u.email,p.email,'') AS email,r.role,t.team_role,
 coalesce(p.verification_status::text,'unverified') AS verification_status,
 coalesce(p.plan,'free') AS plan,coalesce(p.rating_avg,0) AS rating_avg,u.created_at,
 coalesce(p.payment_method_on_file,false) AS payment_method_on_file,
 coalesce(p.access_revoked,false) AS access_revoked,
 p.banned_at,p.banned_reason,p.main_role,p.last_seen_at,f.membership_code,
 CASE WHEN p.banned_at IS NOT NULL THEN 'banned' WHEN p.access_revoked THEN 'suspended' WHEN p.deactivated_at IS NOT NULL THEN 'deactivated' ELSE 'active' END AS account_status
 FROM auth.users u JOIN public.profiles p ON p.user_id=u.id LEFT JOIN public.founding_members f ON f.user_id=u.id
 LEFT JOIN public.user_roles r ON r.user_id=u.id AND r.role=public.active_role(u.id) LEFT JOIN public.user_team_roles t ON t.user_id=u.id
 ), filtered AS (
 SELECT * FROM accounts WHERE (_search IS NULL OR _search='' OR position(lower(trim(_search)) in lower(name||' '||email))>0)
 AND (_main='all' OR coalesce(main_role::text,'review')=_main)
 AND (_plan='all' OR plan=_plan) AND (_status='all' OR account_status=_status)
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
$function$;
REVOKE ALL ON FUNCTION public.member_directory(text,text,text,text,integer,boolean,text,text,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.member_directory(text,text,text,text,integer,boolean,text,text,text) TO authenticated;

CREATE OR REPLACE FUNCTION public.admin_funnel_report(_days integer DEFAULT 30)
 RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO '' AS $function$
DECLARE since timestamptz := now() - make_interval(days => least(greatest(coalesce(_days, 30), 1), 365)); events jsonb; sources jsonb; accounts jsonb;
BEGIN
  IF NOT public.is_admin() THEN RAISE EXCEPTION 'Staff only'; END IF;
  SELECT coalesce(jsonb_agg(jsonb_build_object('name', e.name, 'role', e.role, 'count', e.n) ORDER BY e.name, e.role), '[]'::jsonb) INTO events
  FROM (SELECT name, role, count(*)::int AS n FROM public.funnel_events WHERE created_at >= since GROUP BY 1, 2) e;
  SELECT coalesce(jsonb_agg(jsonb_build_object('source', s.source, 'campaign', s.campaign, 'visitors', s.n) ORDER BY s.n DESC), '[]'::jsonb) INTO sources
  FROM (SELECT source, campaign, count(DISTINCT visitor)::int AS n FROM public.funnel_events WHERE created_at >= since AND source IS NOT NULL GROUP BY 1, 2 ORDER BY 3 DESC LIMIT 20) s;
  SELECT jsonb_object_agg(r.role, jsonb_build_object(
    'registration_completed', (SELECT count(*) FROM public.profiles p WHERE p.main_role = r.role AND p.created_at >= since),
    'email_verified', (SELECT count(*) FROM public.profiles p JOIN auth.users u ON u.id = p.user_id WHERE p.main_role = r.role AND p.created_at >= since AND u.email_confirmed_at IS NOT NULL),
    'payout_setup_completed', CASE WHEN r.role = 'worker' THEN (SELECT count(*) FROM public.profiles p WHERE p.whop_verified_at >= since) END,
    'first_interest_submitted', CASE WHEN r.role = 'worker' THEN (SELECT count(*) FROM (SELECT min(n.started_at) AS first_at FROM public.task_negotiations n GROUP BY n.worker_id) f WHERE f.first_at >= since) END,
    'first_task_published', CASE WHEN r.role = 'client' THEN (SELECT count(*) FROM (SELECT min(t.created_at) AS first_at FROM public.tasks t GROUP BY t.client_id) f WHERE f.first_at >= since) END,
    'first_project_completed', CASE WHEN r.role = 'worker'
      THEN (SELECT count(*) FROM (SELECT min(e.created_at) AS first_at FROM public.earnings_ledger e GROUP BY e.worker_id) f WHERE f.first_at >= since)
      ELSE (SELECT count(*) FROM (SELECT min(e.created_at) AS first_at FROM public.earnings_ledger e JOIN public.tasks t ON t.id = e.task_id GROUP BY t.client_id) f WHERE f.first_at >= since) END))
  INTO accounts FROM (VALUES ('client'::public.app_role), ('worker'::public.app_role)) r(role);
  RETURN jsonb_build_object('days', least(greatest(coalesce(_days, 30), 1), 365), 'events', events, 'sources', sources, 'accounts', accounts);
END $function$;
CREATE OR REPLACE FUNCTION public.check_request_access() RETURNS void LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE path text:=coalesce(current_setting('request.path',true),'');
BEGIN
 IF (SELECT auth.role()) <> 'authenticated' THEN RETURN; END IF;
 IF NOT public.session_is_active() THEN RAISE EXCEPTION 'This session has ended. Sign in again.' USING ERRCODE='28000'; END IF;
 IF NOT public.session_is_assured() THEN RAISE EXCEPTION 'Enter your authenticator code to continue.' USING ERRCODE='28000'; END IF;
 -- Deactivated accounts can hydrate their own account and request reactivation, but cannot use normal workspace RPCs or records.
 IF EXISTS(SELECT 1 FROM public.profiles WHERE user_id=(SELECT auth.uid()) AND deactivated_at IS NOT NULL)
 AND path NOT IN ('/profiles','/user_roles','/rpc/current_team_role','/rpc/account_settings') THEN
  RAISE EXCEPTION 'Your account is deactivated. Reactivate it to continue.' USING ERRCODE='42501';
 END IF;

 IF EXISTS(SELECT FROM public.employees e WHERE e.user_id=auth.uid() AND NOT e.linked)
 AND path NOT IN ('/profiles','/user_roles','/rpc/current_team_role','/rpc/assert_workspace_access',
 '/rpc/member_directory','/rpc/manage_employee','/rpc/is_super_admin','/rpc/is_admin','/rpc/is_finance_admin')
 AND left(path,11)<>'/rpc/admin_' THEN
   RAISE EXCEPTION 'Employee accounts only have team access' USING ERRCODE='42501';
 END IF;
END $$;
NOTIFY pgrst, 'reload schema';

CREATE OR REPLACE FUNCTION public.admin_users(_search text DEFAULT '',_role text DEFAULT 'all',_verification text DEFAULT 'all',_sort text DEFAULT 'newest',_page integer DEFAULT 0,_export boolean DEFAULT false)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT public.member_directory(_search,_role,_verification,_sort,_page,_export)
$$;
