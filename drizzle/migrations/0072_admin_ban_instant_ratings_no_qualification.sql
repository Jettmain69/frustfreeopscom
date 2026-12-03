-- 1. Ratings publish immediately; no review hold.
CREATE OR REPLACE FUNCTION public.rating_is_visible(_status text, _created_at timestamp with time zone)
 RETURNS boolean LANGUAGE sql STABLE SET search_path TO ''
AS $function$ SELECT _status IS DISTINCT FROM 'held' $function$;

CREATE OR REPLACE FUNCTION public.validate_rating_record()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO ''
AS $function$ DECLARE t public.tasks; BEGIN
 IF TG_OP='UPDATE' THEN RAISE EXCEPTION 'Rating evidence is immutable'; END IF;
 IF NEW.quality_of_work IS NULL OR NEW.quality_of_work NOT BETWEEN 1 AND 5 OR NEW.timely_delivery IS NULL OR NEW.timely_delivery NOT BETWEEN 1 AND 5 OR NEW.communication IS NULL OR NEW.communication NOT BETWEEN 1 AND 5 OR NEW.professionalism_reliability IS NULL OR NEW.professionalism_reliability NOT BETWEEN 1 AND 5 OR NEW.technical_competence IS NULL OR NEW.technical_competence NOT BETWEEN 1 AND 5 THEN RAISE EXCEPTION 'All five scores must be between 1 and 5'; END IF;
 SELECT * INTO t FROM public.tasks WHERE id=NEW.task_id FOR UPDATE;
 IF NOT FOUND OR t.status<>'approved' OR NEW.rater_id IS DISTINCT FROM (select auth.uid()) OR NOT ((t.client_id=NEW.rater_id AND t.locked_by=NEW.ratee_id) OR (t.locked_by=NEW.rater_id AND t.client_id=NEW.ratee_id)) THEN RAISE EXCEPTION 'Only participants may rate approved work'; END IF;
 IF EXISTS(SELECT 1 FROM public.ratings WHERE task_id=NEW.task_id AND rater_id=NEW.rater_id) THEN RAISE EXCEPTION 'Already rated'; END IF;
 NEW.score:=round((NEW.quality_of_work+NEW.timely_delivery+NEW.communication+NEW.professionalism_reliability+NEW.technical_competence)::numeric/5);
 NEW.would_rehire:=CASE WHEN NEW.rater_id=t.client_id THEN t.would_rehire ELSE NULL END;
 NEW.status:='approved'; NEW.created_at:=now(); NEW.reviewed_at:=NULL; NEW.reviewed_by:=NULL; RETURN NEW; END $function$;

DROP FUNCTION IF EXISTS public.admin_review_rating(uuid, text);
DROP FUNCTION IF EXISTS public.admin_rating_queue(integer);

-- 2. Worker qualification review is retired: every worker has full access.
DROP FUNCTION IF EXISTS public.submit_qualification_task(uuid, text, text);
DROP FUNCTION IF EXISTS public.admin_review_qualification(uuid, boolean, text);
DROP FUNCTION IF EXISTS public.admin_save_qualification_task(uuid, text, text, integer, boolean);
DROP FUNCTION IF EXISTS public.admin_qualification_queue();
ALTER TABLE public.profiles ALTER COLUMN worker_stage SET DEFAULT 'qualified';
UPDATE public.profiles SET worker_stage='qualified' WHERE worker_stage IS DISTINCT FROM 'qualified';
COMMENT ON COLUMN public.profiles.worker_stage IS 'DEPRECATED: worker qualification review was removed; always qualified and never checked.';
COMMENT ON TABLE public.qualification_tasks IS 'DEPRECATED: worker qualification review was removed; kept as history only.';
COMMENT ON TABLE public.qualification_submissions IS 'DEPRECATED: worker qualification review was removed; kept as history only.';
COMMENT ON TABLE public.qualification_reviews IS 'DEPRECATED: worker qualification review was removed; kept as history only.';

-- 3. Ban an account with a reason.
ALTER TABLE public.profiles ADD COLUMN banned_at timestamptz, ADD COLUMN banned_reason text, ADD COLUMN banned_by uuid;

CREATE OR REPLACE FUNCTION public.admin_ban_user(_user_id uuid, _reason text)
 RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO ''
AS $function$
DECLARE why text := btrim(coalesce(_reason,''));
BEGIN
  IF NOT public.is_admin() THEN RAISE EXCEPTION 'Admins only'; END IF;
  IF char_length(why) < 5 THEN RAISE EXCEPTION 'Give a reason for the ban (at least 5 characters)'; END IF;
  IF char_length(why) > 1000 THEN RAISE EXCEPTION 'Keep the reason under 1000 characters'; END IF;
  IF _user_id = (SELECT auth.uid()) THEN RAISE EXCEPTION 'You cannot ban your own account'; END IF;
  IF _user_id = (SELECT user_id FROM public.platform_owner WHERE singleton) THEN RAISE EXCEPTION 'The primary owner''s account cannot be banned'; END IF;
  IF EXISTS(SELECT 1 FROM public.user_team_roles WHERE user_id=_user_id) AND NOT public.is_super_admin() THEN RAISE EXCEPTION 'Only a super-admin can ban a team member'; END IF;
  IF EXISTS(SELECT 1 FROM public.profiles WHERE user_id=_user_id AND banned_at IS NOT NULL) THEN RAISE EXCEPTION 'This account is already banned'; END IF;
  UPDATE public.profiles SET access_revoked=true, banned_at=now(), banned_reason=why, banned_by=(SELECT auth.uid()) WHERE user_id=_user_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Account not found'; END IF;
END $function$;
REVOKE EXECUTE ON FUNCTION public.admin_ban_user(uuid, text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.admin_ban_user(uuid, text) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.admin_set_user_access(_user_id uuid, _revoked boolean)
 RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO ''
AS $function$
BEGIN
  IF NOT public.is_admin() THEN RAISE EXCEPTION 'Admins only'; END IF;
  IF _revoked IS NULL THEN RAISE EXCEPTION 'Choose revoke or restore'; END IF;
  IF _user_id = (SELECT auth.uid()) THEN RAISE EXCEPTION 'You cannot change your own access'; END IF;
  IF _user_id = (SELECT user_id FROM public.platform_owner WHERE singleton) THEN RAISE EXCEPTION 'The primary owner''s access cannot be changed'; END IF;
  IF EXISTS(SELECT 1 FROM public.user_team_roles WHERE user_id=_user_id) AND NOT public.is_super_admin() THEN RAISE EXCEPTION 'Only a super-admin can change a team member''s access'; END IF;
  -- Restoring access also lifts a ban.
  UPDATE public.profiles SET access_revoked=_revoked,
    banned_at=CASE WHEN _revoked THEN banned_at END, banned_reason=CASE WHEN _revoked THEN banned_reason END, banned_by=CASE WHEN _revoked THEN banned_by END
   WHERE user_id=_user_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Account not found'; END IF;
END $function$;

CREATE OR REPLACE FUNCTION public.log_admin_change()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO ''
AS $function$ DECLARE b jsonb:='{}'; a jsonb:='{}'; changes jsonb; act text; target uuid; BEGIN
 IF (select auth.uid()) IS NULL OR NOT public.is_admin() THEN RETURN NULL; END IF;
 IF TG_OP<>'INSERT' THEN b:=to_jsonb(OLD); END IF; IF TG_OP<>'DELETE' THEN a:=to_jsonb(NEW); END IF;
 SELECT coalesce(jsonb_object_agg(k,jsonb_build_object('before',b->k,'after',a->k)),'{}') INTO changes FROM jsonb_object_keys(b||a) k WHERE b->k IS DISTINCT FROM a->k AND k NOT IN ('rating_avg','last_seen_at','pro_upsell_last_shown_at','pro_upsell_last_dismissed_at','pro_upsell_day','pro_upsell_daily_count','file_path','response_text','response_url','email','phone','whop_account_id','whop_sandbox_account_id','terms_accepted_at');
 IF changes='{}' THEN RETURN NULL; END IF;
 target:=CASE WHEN coalesce(a->>'id',b->>'id',a->>'user_id',b->>'user_id') ~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$' THEN coalesce(a->>'id',b->>'id',a->>'user_id',b->>'user_id')::uuid ELSE NULL END;
 act:=CASE TG_TABLE_NAME WHEN 'tasks' THEN CASE WHEN changes ? 'pricing_reviewed_at' THEN 'price_review' WHEN changes ? 'taken_down_at' THEN 'task_take_down' WHEN changes ? 'paid_at' THEN 'payment_confirmation' ELSE 'task_update' END WHEN 'ratings' THEN 'rating_'||coalesce(a->>'status','deleted') WHEN 'payout_requests' THEN 'payout_'||coalesce(a->>'status','deleted') WHEN 'dispute_resolutions' THEN 'dispute_decision' WHEN 'user_roles' THEN 'user_role_change' WHEN 'user_team_roles' THEN 'team_role_change'
  WHEN 'profiles' THEN CASE WHEN changes ? 'banned_at' THEN CASE WHEN a->>'banned_at' IS NULL THEN 'account_unban' ELSE 'account_ban' END WHEN changes ? 'access_revoked' THEN CASE WHEN (a->>'access_revoked')::boolean THEN 'access_revoked' ELSE 'access_restored' END ELSE 'profiles_'||lower(TG_OP) END
  ELSE TG_TABLE_NAME||'_'||lower(TG_OP) END;
 INSERT INTO public.admin_activity_log(admin_id,action_type,target_type,target_id,details) VALUES((select auth.uid()),act,TG_TABLE_NAME,target,jsonb_build_object('operation',TG_OP,'changes',changes)); RETURN NULL; END $function$;

CREATE OR REPLACE FUNCTION public.admin_users(_search text DEFAULT ''::text, _role text DEFAULT 'all'::text, _verification text DEFAULT 'all'::text, _sort text DEFAULT 'newest'::text, _page integer DEFAULT 0, _export boolean DEFAULT false)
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
 p.banned_at,p.banned_reason
 FROM auth.users u LEFT JOIN public.profiles p ON p.user_id=u.id
 LEFT JOIN public.user_roles r ON r.user_id=u.id AND r.role=public.active_role(u.id) LEFT JOIN public.user_team_roles t ON t.user_id=u.id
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