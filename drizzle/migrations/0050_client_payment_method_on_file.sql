ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS payment_method_on_file boolean NOT NULL DEFAULT false;

CREATE OR REPLACE FUNCTION public.require_client_kyc() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
BEGIN
 IF (TG_OP='INSERT' OR NEW.status IN ('pending_price_review','scheduling_open')) AND NOT EXISTS(SELECT 1 FROM public.profiles WHERE user_id=NEW.client_id AND length(btrim(coalesce(business_name,''))) BETWEEN 2 AND 120 AND length(btrim(coalesce(typical_needs,''))) BETWEEN 3 AND 1000) THEN RAISE EXCEPTION 'Complete profile setup before posting a task'; END IF;
 IF TG_OP='INSERT' AND NOT EXISTS(SELECT 1 FROM public.profiles WHERE user_id=NEW.client_id AND payment_method_on_file) THEN RAISE EXCEPTION 'Authorize a payment method before posting a task'; END IF;
 RETURN NEW;
END $$;

CREATE OR REPLACE FUNCTION public.require_scheduling_payment_method() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
BEGIN
 IF NOT EXISTS(SELECT 1 FROM public.tasks t JOIN public.profiles p ON p.user_id=t.client_id WHERE t.id=NEW.task_id AND p.payment_method_on_file) THEN
  RAISE EXCEPTION 'Add a payment method to schedule calls for high-value tasks.'; END IF;
 RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS require_scheduling_payment_method ON public.task_time_slots;
CREATE TRIGGER require_scheduling_payment_method BEFORE INSERT ON public.task_time_slots FOR EACH ROW EXECUTE FUNCTION public.require_scheduling_payment_method();
DROP TRIGGER IF EXISTS require_scheduling_payment_method ON public.scheduled_calls;
CREATE TRIGGER require_scheduling_payment_method BEFORE INSERT ON public.scheduled_calls FOR EACH ROW EXECUTE FUNCTION public.require_scheduling_payment_method();

CREATE OR REPLACE FUNCTION public.confirm_payment_method_internal(_user_id uuid, _on_file boolean) RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path TO '' AS $$
 UPDATE public.profiles SET payment_method_on_file=_on_file WHERE user_id=_user_id;
$$;
REVOKE EXECUTE ON FUNCTION public.confirm_payment_method_internal(uuid, boolean) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.confirm_payment_method_internal(uuid, boolean) TO service_role;

CREATE OR REPLACE FUNCTION public.admin_set_payment_method(_user_id uuid, _on_file boolean) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
BEGIN
 IF NOT public.is_admin() THEN RAISE EXCEPTION 'Admins only'; END IF;
 UPDATE public.profiles SET payment_method_on_file=_on_file WHERE user_id=_user_id;
 IF NOT FOUND THEN RAISE EXCEPTION 'User not found'; END IF;
 INSERT INTO public.admin_activity_log(admin_id,action_type,target_type,target_id,details)
 VALUES((select auth.uid()),'payment_method_change','profile',_user_id,jsonb_build_object('payment_method_on_file',_on_file));
END $$;
REVOKE EXECUTE ON FUNCTION public.admin_set_payment_method(uuid, boolean) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.admin_set_payment_method(uuid, boolean) TO authenticated;

CREATE OR REPLACE FUNCTION public.admin_users(_search text DEFAULT ''::text, _role text DEFAULT 'all'::text, _verification text DEFAULT 'all'::text, _sort text DEFAULT 'newest'::text, _page integer DEFAULT 0, _export boolean DEFAULT false)
 RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO '' AS $function$
DECLARE _result jsonb;
BEGIN
 IF NOT public.is_admin() THEN RAISE EXCEPTION 'Admins only'; END IF;
 IF _role NOT IN ('all','client','worker') OR _verification NOT IN ('all','unverified','pending','verified') OR _sort NOT IN ('newest','oldest','role','verification','rating') THEN RAISE EXCEPTION 'Invalid user filters'; END IF;
 WITH accounts AS (
 SELECT u.id AS user_id,coalesce(p.name,'') AS name,coalesce(u.email,p.email,'') AS email,r.role,t.team_role,
 coalesce(p.verification_status::text,'unverified') AS verification_status,
 CASE WHEN r.role='worker' THEN p.worker_stage ELSE NULL END AS worker_stage,
 coalesce(p.plan,'free') AS plan,coalesce(p.rating_avg,0) AS rating_avg,u.created_at,
 coalesce(p.payment_method_on_file,false) AS payment_method_on_file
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
$function$;