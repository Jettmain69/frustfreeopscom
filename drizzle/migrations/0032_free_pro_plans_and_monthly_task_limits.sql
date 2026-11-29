ALTER TABLE public.profiles ADD COLUMN plan text NOT NULL DEFAULT 'free' CHECK(plan IN ('free','pro'));
CREATE FUNCTION public.plan_config() RETURNS jsonb LANGUAGE sql IMMUTABLE SET search_path='' AS $$ SELECT '{"high_value_threshold":100,"worker_monthly_limit":2,"client_monthly_limit":3}'::jsonb $$;
CREATE FUNCTION public.plan_month() RETURNS date LANGUAGE sql STABLE SET search_path='' AS $$ SELECT date_trunc('month',now() AT TIME ZONE 'UTC')::date $$;
CREATE TABLE public.worker_monthly_task_access(worker_id uuid NOT NULL REFERENCES public.profiles(user_id),month_start date NOT NULL,task_ids uuid[] NOT NULL DEFAULT '{}',created_at timestamptz NOT NULL DEFAULT now(),PRIMARY KEY(worker_id,month_start));
GRANT SELECT ON public.worker_monthly_task_access TO authenticated;
GRANT ALL ON public.worker_monthly_task_access TO service_role;
ALTER TABLE public.worker_monthly_task_access ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Workers read own monthly allocation" ON public.worker_monthly_task_access FOR SELECT TO authenticated USING(worker_id=(select auth.uid()));
CREATE FUNCTION public.current_worker_task_ids() RETURNS uuid[] LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$ SELECT coalesce((SELECT task_ids FROM public.worker_monthly_task_access WHERE worker_id=(select auth.uid()) AND month_start=public.plan_month()),'{}'::uuid[]) $$;
CREATE FUNCTION public.current_plan() RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$ SELECT coalesce((SELECT plan FROM public.profiles WHERE user_id=(select auth.uid())),'free') $$;
CREATE FUNCTION public.initialize_worker_task_access() RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE uid uuid := (select auth.uid());
BEGIN
 IF uid IS NULL OR NOT EXISTS(SELECT 1 FROM public.user_roles WHERE user_id=uid AND role='worker') THEN RAISE EXCEPTION 'Workers only'; END IF;
 PERFORM 1 FROM public.profiles WHERE user_id=uid FOR UPDATE;
 INSERT INTO public.worker_monthly_task_access(worker_id,month_start,task_ids)
 SELECT uid,public.plan_month(),ARRAY(SELECT t.id FROM public.tasks t WHERE t.status='open' AND t.approved_price>(public.plan_config()->>'high_value_threshold')::numeric AND t.client_id<>uid AND (t.deadline IS NULL OR t.deadline>now()) ORDER BY t.created_at,t.id LIMIT (public.plan_config()->>'worker_monthly_limit')::integer)
 ON CONFLICT(worker_id,month_start) DO NOTHING;
END $$;
ALTER POLICY "Clients and workers can view eligible tasks" ON public.tasks TO authenticated USING(
 (client_id=(select auth.uid()) AND EXISTS(SELECT 1 FROM public.user_roles r WHERE r.user_id=(select auth.uid()) AND r.role='client')) OR
 (EXISTS(SELECT 1 FROM public.user_roles r WHERE r.user_id=(select auth.uid()) AND r.role='worker') AND
 (locked_by=(select auth.uid()) OR (status='open' AND (approved_price IS NULL OR approved_price<=(select (public.plan_config()->>'high_value_threshold')::numeric) OR (select public.current_plan())='pro' OR id=ANY((select public.current_worker_task_ids())::uuid[]))))));
CREATE FUNCTION public.worker_task_feed() RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE uid uuid := (select auth.uid()); ids uuid[]; pro boolean; threshold numeric := (public.plan_config()->>'high_value_threshold')::numeric;
BEGIN
 PERFORM public.initialize_worker_task_access();
 ids:=public.current_worker_task_ids(); pro:=public.current_plan()='pro';
 RETURN jsonb_build_object('tasks',coalesce((SELECT jsonb_agg(t ORDER BY t.created_at DESC,t.id) FROM public.tasks t WHERE t.status='open' AND t.client_id<>uid AND (t.deadline IS NULL OR t.deadline>now()) AND (t.approved_price IS NULL OR t.approved_price<=threshold OR pro OR t.id=ANY(ids))),'[]'::jsonb),
 'hidden_high_value_count',CASE WHEN pro THEN 0 ELSE (SELECT count(*) FROM public.tasks t WHERE t.status='open' AND t.client_id<>uid AND (t.deadline IS NULL OR t.deadline>now()) AND t.approved_price>threshold AND NOT t.id=ANY(ids)) END,'config',public.plan_config());
END $$;
CREATE FUNCTION public.client_plan_usage() RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF (select auth.uid()) IS NULL OR NOT EXISTS(SELECT 1 FROM public.user_roles WHERE user_id=(select auth.uid()) AND role='client') THEN RAISE EXCEPTION 'Clients only'; END IF;
 RETURN jsonb_build_object('plan',public.current_plan(),'active_count',(SELECT count(*) FROM public.tasks WHERE client_id=(select auth.uid()) AND created_at>=public.plan_month()::timestamp AT TIME ZONE 'UTC' AND created_at<(public.plan_month()+interval '1 month')::timestamp AT TIME ZONE 'UTC' AND status::text IN ('payment_due','open','locked')),'config',public.plan_config());
END $$;
CREATE FUNCTION public.enforce_client_plan_limit() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE p public.profiles; increasing boolean := false; start_date timestamptz := public.plan_month()::timestamp AT TIME ZONE 'UTC';
BEGIN
 IF NEW.created_at<start_date OR NEW.created_at>=start_date+interval '1 month' OR NEW.status::text NOT IN ('payment_due','open','locked') THEN RETURN NEW; END IF;
 IF TG_OP='INSERT' THEN increasing:=true; ELSE increasing:=OLD.status::text NOT IN ('payment_due','open','locked') OR OLD.client_id IS DISTINCT FROM NEW.client_id OR OLD.created_at<start_date OR OLD.created_at>=start_date+interval '1 month'; END IF;
 IF NOT increasing THEN RETURN NEW; END IF;
 SELECT * INTO p FROM public.profiles WHERE user_id=NEW.client_id FOR UPDATE;
 IF p.plan='free' AND (SELECT count(*) FROM public.tasks WHERE client_id=NEW.client_id AND id<>NEW.id AND created_at>=start_date AND created_at<start_date+interval '1 month' AND status::text IN ('payment_due','open','locked')) >= (public.plan_config()->>'client_monthly_limit')::integer THEN RAISE EXCEPTION 'Free plan allows 3 active tasks posted this calendar month. Complete a task or upgrade to Pro.'; END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.enforce_client_plan_limit() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER enforce_client_plan_limit BEFORE INSERT OR UPDATE OF status,client_id,created_at ON public.tasks FOR EACH ROW EXECUTE FUNCTION public.enforce_client_plan_limit();
DO $$ DECLARE definition text; BEGIN
 SELECT pg_get_functiondef('public.submit_task_for_pricing(text,text,text,numeric,numeric,timestamptz,uuid)'::regprocedure) INTO definition;
 EXECUTE replace(definition,'BEGIN','BEGIN
 PERFORM 1 FROM public.profiles WHERE user_id=(select auth.uid()) FOR UPDATE;
 IF public.current_plan()=''free'' AND (public.client_plan_usage()->>''active_count'')::integer >= (public.plan_config()->>''client_monthly_limit'')::integer THEN RAISE EXCEPTION ''Free plan active-task limit reached. Complete a task or upgrade to Pro.''; END IF;');
 SELECT pg_get_functiondef('public.start_task_negotiation(uuid)'::regprocedure) INTO definition;
 EXECUTE replace(definition,'PERFORM public.release_expired_locks();','PERFORM public.initialize_worker_task_access();
 IF EXISTS(SELECT 1 FROM public.tasks WHERE id=_task_id AND approved_price>(public.plan_config()->>''high_value_threshold'')::numeric) AND public.current_plan()<>''pro'' AND NOT _task_id=ANY(public.current_worker_task_ids()) THEN RAISE EXCEPTION ''Upgrade to Pro to see all high-value tasks''; END IF;
 PERFORM public.release_expired_locks();');
 SELECT pg_get_functiondef('public.admin_users(text,text,text,text,integer,boolean)'::regprocedure) INTO definition;
 EXECUTE replace(definition,'coalesce(p.rating_avg,0) AS rating_avg','coalesce(p.plan,''free'') AS plan,coalesce(p.rating_avg,0) AS rating_avg');
END $$;
CREATE OR REPLACE FUNCTION public.submit_task_placement(_title text,_description text,_category text,_min_price numeric,_max_price numeric,_deadline timestamptz,_premium boolean DEFAULT false,_tags text[] DEFAULT '{}',_task_id uuid DEFAULT NULL) RETURNS public.tasks LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE t public.tasks;
BEGIN
 IF _premium THEN RAISE EXCEPTION 'Premium placement is retired. Pro clients can select rated workers.'; END IF;
 IF cardinality(coalesce(_tags,'{}'))>20 OR EXISTS(SELECT 1 FROM unnest(_tags) tag WHERE tag IS NULL OR length(btrim(tag)) NOT BETWEEN 1 AND 60) THEN RAISE EXCEPTION 'Use at most 20 tags, each 1 to 60 characters'; END IF;
 t:=public.submit_task_for_pricing(_title,_description,_category,_min_price,_max_price,_deadline,_task_id);
 UPDATE public.tasks SET premium=false,is_premium=false,tags=coalesce(_tags,'{}') WHERE id=t.id RETURNING * INTO t;
 RETURN t;
END $$;
CREATE OR REPLACE FUNCTION public.classify_premium_task() RETURNS trigger LANGUAGE plpgsql SET search_path='' AS $$ BEGIN NEW.premium:=false; NEW.is_premium:=false; RETURN NEW; END $$;
CREATE OR REPLACE FUNCTION public.mirror_premium_placement() RETURNS trigger LANGUAGE plpgsql SET search_path='' AS $$ BEGIN NEW.premium:=false; NEW.is_premium:=false; RETURN NEW; END $$;
CREATE OR REPLACE FUNCTION public.enforce_standard_negotiation() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$ BEGIN RETURN NEW; END $$;
CREATE OR REPLACE FUNCTION public.notify_premium_matches() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$ BEGIN RETURN NEW; END $$;
CREATE FUNCTION public.browse_rated_workers(_page integer DEFAULT 0) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF (select auth.uid()) IS NULL OR public.current_plan()<>'pro' OR NOT EXISTS(SELECT 1 FROM public.user_roles WHERE user_id=(select auth.uid()) AND role='client') THEN RAISE EXCEPTION 'Pro clients only'; END IF;
 RETURN jsonb_build_object('total',(SELECT count(*) FROM public.profiles p JOIN public.user_roles r ON r.user_id=p.user_id WHERE r.role='worker' AND p.identity_verification_status='verified' AND p.user_id<>(select auth.uid())),
 'workers',coalesce((SELECT jsonb_agg(w ORDER BY w.rating_avg DESC,w.name,w.user_id) FROM (SELECT p.user_id,p.name,p.rating_avg,p.identity_verification_status='verified' AS verified,p.work_categories,p.skills FROM public.profiles p JOIN public.user_roles r ON r.user_id=p.user_id WHERE r.role='worker' AND p.identity_verification_status='verified' AND p.user_id<>(select auth.uid()) ORDER BY p.rating_avg DESC,p.name,p.user_id LIMIT 25 OFFSET greatest(coalesce(_page,0),0)*25) w),'[]'::jsonb));
END $$;
CREATE FUNCTION public.select_rated_worker(_task_id uuid,_worker_id uuid) RETURNS public.tasks LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE t public.tasks;
BEGIN
 IF (select auth.uid()) IS NULL OR public.current_plan()<>'pro' OR NOT EXISTS(SELECT 1 FROM public.user_roles WHERE user_id=(select auth.uid()) AND role='client') THEN RAISE EXCEPTION 'Pro clients only'; END IF;
 SELECT * INTO t FROM public.tasks WHERE id=_task_id FOR UPDATE;
 IF NOT FOUND OR t.client_id<>(select auth.uid()) THEN RAISE EXCEPTION 'Select one of your own tasks'; END IF;
 IF t.status<>'open' OR t.approved_price IS NULL OR t.locked_by IS NOT NULL OR t.active_negotiation_id IS NOT NULL THEN RAISE EXCEPTION 'Task is not available for direct selection'; END IF;
 IF t.deadline IS NOT NULL AND t.deadline<=now() THEN RAISE EXCEPTION 'The task deadline has passed'; END IF;
 IF _worker_id=t.client_id OR NOT EXISTS(SELECT 1 FROM public.profiles p JOIN public.user_roles r ON r.user_id=p.user_id WHERE p.user_id=_worker_id AND r.role='worker' AND p.identity_verification_status='verified') THEN RAISE EXCEPTION 'Select an identity-verified worker'; END IF;
 UPDATE public.tasks SET status='locked',locked_by=_worker_id,premium_selected_worker_id=_worker_id,locked_at=now(),lock_expires_at=now()+CASE WHEN price<20 THEN interval '2 hours' ELSE interval '24 hours' END WHERE id=t.id RETURNING * INTO t;
 INSERT INTO public.worker_notifications(worker_id,task_id,kind,title,body) VALUES(_worker_id,t.id,'direct_selected',t.title,'You have been selected for this task. Your work timer has started.') ON CONFLICT(worker_id,task_id,kind) DO NOTHING;
 RETURN t;
END $$;
CREATE OR REPLACE FUNCTION public.select_premium_worker(_task_id uuid,_worker_id uuid) RETURNS public.tasks LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$ BEGIN RETURN public.select_rated_worker(_task_id,_worker_id); END $$;
CREATE OR REPLACE FUNCTION public.premium_task_workers(_task_id uuid) RETURNS TABLE(user_id uuid,name text,rating_avg numeric,verified boolean,payout_verified boolean,matched_tags text[]) LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$ BEGIN RAISE EXCEPTION 'Premium placement is retired. Use Browse Rated Workers.'; END $$;
CREATE FUNCTION public.admin_set_plan(_user_id uuid,_plan text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF (select auth.uid()) IS NULL OR NOT public.is_super_admin() THEN RAISE EXCEPTION 'Super-admins only'; END IF;
 IF _plan IS NULL OR _plan NOT IN ('free','pro') THEN RAISE EXCEPTION 'Choose Free or Pro'; END IF;
 UPDATE public.profiles SET plan=_plan WHERE user_id=_user_id;
 IF NOT FOUND THEN RAISE EXCEPTION 'Profile not found'; END IF;
END $$;
REVOKE EXECUTE ON FUNCTION public.plan_config(),public.plan_month(),public.current_plan(),public.current_worker_task_ids(),public.initialize_worker_task_access(),public.worker_task_feed(),public.client_plan_usage(),public.browse_rated_workers(integer),public.select_rated_worker(uuid,uuid),public.admin_set_plan(uuid,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.plan_config(),public.plan_month(),public.current_plan(),public.current_worker_task_ids(),public.initialize_worker_task_access(),public.worker_task_feed(),public.client_plan_usage(),public.browse_rated_workers(integer),public.select_rated_worker(uuid,uuid),public.admin_set_plan(uuid,text) TO authenticated,service_role;
COMMENT ON COLUMN public.tasks.premium IS 'DEPRECATED: per-task premium placement replaced by profile Free/Pro plans';
COMMENT ON COLUMN public.tasks.is_premium IS 'DEPRECATED: per-task premium placement replaced by profile Free/Pro plans';
COMMENT ON TABLE public.premium_memberships IS 'DEPRECATED: replaced by public.profiles.plan; legacy records retained, not used for Pro access';