ALTER TABLE public.tasks ADD COLUMN premium boolean NOT NULL DEFAULT false, ADD COLUMN tags text[] NOT NULL DEFAULT '{}', ADD COLUMN premium_selected_worker_id uuid REFERENCES public.profiles(user_id);
UPDATE public.tasks SET premium=is_premium;
CREATE INDEX tasks_premium_selected_worker_idx ON public.tasks(premium_selected_worker_id);
COMMENT ON COLUMN public.tasks.is_premium IS 'DEPRECATED: replaced by explicit client-selected premium; mirrored for compatibility with existing negotiation checks.';
CREATE OR REPLACE FUNCTION public.classify_premium_task() RETURNS trigger LANGUAGE plpgsql SET search_path='' AS $$ BEGIN NEW.is_premium:=NEW.premium; RETURN NEW; END; $$;
CREATE FUNCTION public.mirror_premium_placement() RETURNS trigger LANGUAGE plpgsql SET search_path='' AS $$ BEGIN
 NEW.is_premium:=NEW.premium;
 IF NEW.premium AND NEW.approved_price IS NOT NULL AND NEW.approved_price<700 THEN RAISE EXCEPTION 'Premium placement requires an approved price of at least $700'; END IF;
 RETURN NEW;
END; $$;
CREATE TRIGGER mirror_premium_placement BEFORE INSERT OR UPDATE ON public.tasks FOR EACH ROW EXECUTE FUNCTION public.mirror_premium_placement();
CREATE FUNCTION public.normalized_task_tags(_tags text[]) RETURNS text[] LANGUAGE sql IMMUTABLE SET search_path='' AS $$ SELECT COALESCE(array_agg(DISTINCT CASE WHEN lower(btrim(tag))='content writing' THEN 'content' ELSE lower(btrim(tag)) END) FILTER(WHERE btrim(tag)<>''),'{}'::text[]) FROM unnest(COALESCE(_tags,'{}'::text[])) tag; $$;
CREATE FUNCTION public.premium_worker_matches(_task_id uuid,_worker_id uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT EXISTS(SELECT 1 FROM public.tasks t JOIN public.profiles p ON p.user_id=_worker_id JOIN public.user_roles r ON r.user_id=p.user_id AND r.role='worker' WHERE t.id=_task_id AND t.premium AND p.user_id<>t.client_id AND public.normalized_task_tags(t.tags||ARRAY[t.category]) && public.normalized_task_tags(p.work_categories||p.skills));
$$;
CREATE TABLE public.worker_notifications(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),worker_id uuid NOT NULL REFERENCES public.profiles(user_id),task_id uuid NOT NULL REFERENCES public.tasks(id),kind text NOT NULL CHECK(kind IN ('premium_match','premium_selected')),title text NOT NULL,body text NOT NULL,created_at timestamptz NOT NULL DEFAULT now(),read_at timestamptz,UNIQUE(worker_id,task_id,kind));
GRANT SELECT ON public.worker_notifications TO authenticated;
GRANT ALL ON public.worker_notifications TO service_role;
ALTER TABLE public.worker_notifications ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Workers read own notifications" ON public.worker_notifications FOR SELECT TO authenticated USING(worker_id=(SELECT auth.uid()));
CREATE INDEX worker_notifications_worker_idx ON public.worker_notifications(worker_id,created_at DESC);
CREATE INDEX worker_notifications_task_idx ON public.worker_notifications(task_id);
CREATE FUNCTION public.notify_premium_matches() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$ BEGIN
 IF NEW.premium AND NEW.status='open' AND NEW.approved_price IS NOT NULL AND NEW.premium_selected_worker_id IS NULL AND (TG_OP='INSERT' OR OLD.status IS DISTINCT FROM NEW.status OR OLD.approved_price IS DISTINCT FROM NEW.approved_price) THEN
 INSERT INTO public.worker_notifications(worker_id,task_id,kind,title,body)
 SELECT p.user_id,NEW.id,'premium_match',NEW.title,'A new premium task matches your skills. The client will select a worker.' FROM public.profiles p WHERE public.premium_worker_matches(NEW.id,p.user_id)
 ON CONFLICT(worker_id,task_id,kind) DO NOTHING;
 END IF;
 RETURN NEW;
END; $$;
CREATE TRIGGER notify_premium_matches AFTER INSERT OR UPDATE ON public.tasks FOR EACH ROW EXECUTE FUNCTION public.notify_premium_matches();
CREATE FUNCTION public.submit_task_placement(_title text,_description text,_category text,_min_price numeric,_max_price numeric,_deadline timestamptz,_premium boolean DEFAULT false,_tags text[] DEFAULT '{}',_task_id uuid DEFAULT NULL) RETURNS public.tasks LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE t public.tasks; clean_tags text[];
BEGIN
 IF _premium IS NULL THEN RAISE EXCEPTION 'Choose placement'; END IF;
 IF cardinality(COALESCE(_tags,'{}'))>20 OR EXISTS(SELECT 1 FROM unnest(_tags) tag WHERE tag IS NULL OR length(btrim(tag)) NOT BETWEEN 1 AND 60) THEN RAISE EXCEPTION 'Use at most 20 tags, each 1 to 60 characters'; END IF;
 SELECT COALESCE(array_agg(DISTINCT btrim(tag)),'{}'::text[]) INTO clean_tags FROM unnest(COALESCE(_tags,'{}')) tag;
 IF _premium THEN
 IF NOT public.has_premium_membership((select auth.uid())) THEN RAISE EXCEPTION 'Premium placement requires active membership'; END IF;
 IF _min_price<700 THEN RAISE EXCEPTION 'Premium placement starts at $700'; END IF;
 END IF;
 t:=public.submit_task_for_pricing(_title,_description,_category,_min_price,_max_price,_deadline,_task_id);
 UPDATE public.tasks SET premium=_premium,tags=clean_tags WHERE id=t.id RETURNING * INTO t;
 RETURN t;
END; $$;
DROP POLICY "Clients and workers can view eligible tasks" ON public.tasks;
CREATE POLICY "Clients and workers can view eligible tasks" ON public.tasks FOR SELECT TO authenticated USING (
 (client_id=(SELECT auth.uid()) AND EXISTS(SELECT 1 FROM public.user_roles r WHERE r.user_id=(SELECT auth.uid()) AND r.role='client')) OR
 (EXISTS(SELECT 1 FROM public.user_roles r WHERE r.user_id=(SELECT auth.uid()) AND r.role='worker') AND (locked_by=(SELECT auth.uid()) OR (status='open' AND NOT premium))));
CREATE FUNCTION public.premium_task_workers(_task_id uuid) RETURNS TABLE(user_id uuid,name text,rating_avg numeric,verified boolean,payout_verified boolean,matched_tags text[]) LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$ BEGIN
 IF (SELECT auth.uid()) IS NULL OR NOT EXISTS(SELECT 1 FROM public.tasks t JOIN public.user_roles r ON r.user_id=t.client_id AND r.role='client' WHERE t.id=_task_id AND t.client_id=(SELECT auth.uid()) AND t.premium AND t.approved_price IS NOT NULL) THEN RAISE EXCEPTION 'Only the owning client can view matches after pricing approval'; END IF;
 RETURN QUERY SELECT p.user_id,p.name,p.rating_avg,p.verification_status='verified',p.whop_account_id IS NOT NULL AND p.whop_verification_status='approved',
 ARRAY(SELECT unnest(public.normalized_task_tags(t.tags||ARRAY[t.category])) INTERSECT SELECT unnest(public.normalized_task_tags(p.work_categories||p.skills)))
 FROM public.tasks t CROSS JOIN public.profiles p WHERE t.id=_task_id AND public.premium_worker_matches(t.id,p.user_id) ORDER BY p.rating_avg DESC,p.name,p.user_id;
END; $$;
CREATE FUNCTION public.select_premium_worker(_task_id uuid,_worker_id uuid) RETURNS public.tasks LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE t public.tasks;
BEGIN
 SELECT * INTO t FROM public.tasks WHERE id=_task_id FOR UPDATE;
 IF NOT FOUND OR (SELECT auth.uid()) IS NULL OR t.client_id<>(SELECT auth.uid()) OR NOT EXISTS(SELECT 1 FROM public.user_roles WHERE user_id=(SELECT auth.uid()) AND role='client') THEN RAISE EXCEPTION 'Only the task client can select a worker'; END IF;
 IF NOT t.premium OR t.approved_price IS NULL OR t.status<>'open' OR t.locked_by IS NOT NULL OR t.premium_selected_worker_id IS NOT NULL OR t.active_negotiation_id IS NOT NULL THEN RAISE EXCEPTION 'This premium task is not awaiting selection'; END IF;
 IF NOT public.has_premium_membership(t.client_id) THEN RAISE EXCEPTION 'Active premium membership required'; END IF;
 IF t.deadline IS NOT NULL AND t.deadline<=now() THEN RAISE EXCEPTION 'The task deadline has passed'; END IF;
 IF NOT public.premium_worker_matches(t.id,_worker_id) THEN RAISE EXCEPTION 'Select a worker who matches the task category or tags'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.profiles WHERE user_id=_worker_id AND whop_account_id IS NOT NULL AND whop_verification_status='approved') THEN RAISE EXCEPTION 'Worker must complete payout verification before selection'; END IF;
 UPDATE public.tasks SET status='locked',locked_by=_worker_id,premium_selected_worker_id=_worker_id,locked_at=now(),lock_expires_at=now()+CASE WHEN price<20 THEN interval '2 hours' ELSE interval '24 hours' END WHERE id=t.id RETURNING * INTO t;
 INSERT INTO public.worker_notifications(worker_id,task_id,kind,title,body) VALUES(_worker_id,t.id,'premium_selected',t.title,'You have been selected for this premium task. Your work timer has started.') ON CONFLICT(worker_id,task_id,kind) DO NOTHING;
 RETURN t;
END; $$;
CREATE FUNCTION public.mark_worker_notification_read(_notification_id uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$ BEGIN
 IF (SELECT auth.uid()) IS NULL THEN RAISE EXCEPTION 'Sign in first'; END IF;
 UPDATE public.worker_notifications SET read_at=COALESCE(read_at,now()) WHERE id=_notification_id AND worker_id=(SELECT auth.uid());
 IF NOT FOUND THEN RAISE EXCEPTION 'Notification not found'; END IF;
END; $$;
CREATE OR REPLACE FUNCTION public.lock_task(_task_id uuid) RETURNS public.tasks LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$ BEGIN RAISE EXCEPTION 'Premium tasks require final client selection; standard tasks require negotiation'; END; $$;
REVOKE EXECUTE ON FUNCTION public.premium_worker_matches(uuid,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.premium_worker_matches(uuid,uuid) TO service_role;
REVOKE EXECUTE ON FUNCTION public.submit_task_placement(text,text,text,numeric,numeric,timestamptz,boolean,text[],uuid),public.premium_task_workers(uuid),public.select_premium_worker(uuid,uuid),public.mark_worker_notification_read(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.submit_task_placement(text,text,text,numeric,numeric,timestamptz,boolean,text[],uuid),public.premium_task_workers(uuid),public.select_premium_worker(uuid,uuid),public.mark_worker_notification_read(uuid) TO authenticated,service_role;