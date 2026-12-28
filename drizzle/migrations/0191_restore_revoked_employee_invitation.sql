-- Let a Super Admin restore a revoked invitation to pending so it can be re-sent
-- without a duplicate employee record or identity. Access still requires a fresh
-- accepted invitation request followed by password setup.
CREATE OR REPLACE FUNCTION public.manage_employee(op text, payload jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
 IF e.invitation_result IN ('requesting','provisioned') AND e.invitation_attempt_at>now()-interval '90 seconds' THEN RAISE EXCEPTION 'Invitation already in progress'; END IF;
 UPDATE public.employees SET invitation_result='requesting',invitation_attempt=gen_random_uuid(),invitation_attempt_at=now(),invitation_detail=NULL WHERE id=e.id RETURNING * INTO e;
 ELSIF op='restore' AND e.status='revoked' AND NOT e.linked THEN
 UPDATE public.employees SET status='pending',invitation_result=NULL,invitation_detail=NULL WHERE id=e.id RETURNING * INTO e;
 ELSIF op='reactivate' AND e.status='suspended' THEN
 IF NOT EXISTS(SELECT FROM auth.users WHERE id=e.user_id AND lower(email)=e.email) THEN RAISE EXCEPTION 'Employee email has changed. Verify identity before reactivation.'; END IF;
 UPDATE public.employees SET status='active' WHERE id=e.id;
 ELSIF (op='suspend' AND e.status='active') OR (op='remove' AND e.status IN ('active','suspended')) OR (op='revoke' AND e.status='pending') THEN
 UPDATE public.employees SET status=CASE op WHEN 'remove' THEN 'removed' WHEN 'revoke' THEN 'revoked' ELSE 'suspended' END,revoked_at=clock_timestamp() WHERE id=e.id;
 IF NOT e.linked THEN DELETE FROM auth.sessions WHERE user_id=e.user_id; END IF;
 ELSE RAISE EXCEPTION 'Invalid employee transition'; END IF;
 RETURN to_jsonb(e);
END $function$;
NOTIFY pgrst,'reload schema';