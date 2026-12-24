-- Staff can see missed deadlines even before a worker files a claim.
CREATE FUNCTION public.admin_hourly_misses(_page integer DEFAULT 0) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$ BEGIN IF NOT public.is_admin() THEN RAISE EXCEPTION 'Admins only';END IF;RETURN jsonb_build_object('total',(SELECT count(*) FROM public.hourly_incidents),'items',coalesce((SELECT jsonb_agg(x) FROM (SELECT i.id,i.task_id,i.deadline,i.attribution,i.note,t.title,p.name AS worker_name FROM public.hourly_incidents i JOIN public.tasks t ON t.id=i.task_id LEFT JOIN public.profiles p ON p.user_id=i.worker_id ORDER BY i.deadline DESC,i.id LIMIT 25 OFFSET greatest(0,_page)*25)x),'[]'));END $$;
REVOKE ALL ON FUNCTION public.admin_hourly_misses(integer) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.admin_hourly_misses(integer) TO authenticated,service_role;
-- Only work the client deliberately selects is carried to a replacement; never private dispute evidence.
CREATE FUNCTION public.hourly_work_files(_task uuid) RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$ SELECT coalesce(jsonb_agg(x),'[]') FROM (
 SELECT DISTINCT path,name,url FROM (
 SELECT attachment_path path,coalesce(attachment_name,'Work file') name,NULL::text url FROM public.task_messages WHERE task_id=_task AND attachment_path IS NOT NULL
 UNION ALL SELECT deliverable_file_path,'Submitted work file',NULL FROM public.submissions WHERE task_id=_task AND deliverable_file_path IS NOT NULL
 UNION ALL SELECT NULL,'Submitted work link',deliverable_url FROM public.submissions WHERE task_id=_task AND deliverable_url IS NOT NULL
 UNION ALL SELECT x->>'path',x->>'name',x->>'url' FROM public.hourly_assignments a,jsonb_array_elements(a.carried_files) x WHERE a.task_id=_task
 ) f WHERE path IS NULL OR split_part(path,'/',2)<>'evidence')x $$;
REVOKE ALL ON FUNCTION public.hourly_work_files(uuid) FROM PUBLIC,anon,authenticated;
CREATE FUNCTION public.hourly_reopen_selected(_task uuid,_rate numeric,_hours numeric,_scope text,_deadline timestamptz,_increase numeric DEFAULT 0,_files text[] DEFAULT '{}') RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$ DECLARE n uuid;f jsonb;BEGIN
 SELECT coalesce(jsonb_agg(x),'[]') INTO f FROM jsonb_array_elements(public.hourly_work_files(_task)) x WHERE coalesce(x->>'path',x->>'url')=ANY(_files);
 n:=public.hourly_reopen(_task,_rate,_hours,_scope,_deadline,_increase);
 UPDATE public.hourly_assignments SET carried_files=f WHERE task_id=n;RETURN n;END $$;
REVOKE ALL ON FUNCTION public.hourly_reopen_selected(uuid,numeric,numeric,text,timestamptz,numeric,text[]) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.hourly_reopen_selected(uuid,numeric,numeric,text,timestamptz,numeric,text[]) TO authenticated,service_role;
-- Prevent unselected sharing through the old six-argument entry point from browser code.
REVOKE EXECUTE ON FUNCTION public.hourly_reopen(uuid,numeric,numeric,text,timestamptz,numeric) FROM authenticated;
-- Distinguish the temporary response window from a promise of admin resolution.
CREATE FUNCTION public.notify_hourly_staff() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$ DECLARE u uuid;BEGIN
 IF NEW.state='admin' AND (TG_OP='INSERT' OR OLD.state IS DISTINCT FROM 'admin') THEN
 FOR u IN SELECT user_id FROM public.user_team_roles LOOP
 INSERT INTO public.worker_notifications(worker_id,task_id,kind,title,body) SELECT u,t.id,'budget_proposed',t.title,'Hourly claim needs admin review. Open Admin → Disputes → Hourly cases.' FROM public.tasks t WHERE t.id=NEW.task_id ON CONFLICT(worker_id,task_id,kind) DO UPDATE SET body=excluded.body,read_at=NULL,cleared_at=NULL,created_at=now();END LOOP;END IF;RETURN NEW;END $$;
REVOKE ALL ON FUNCTION public.notify_hourly_staff() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER notify_hourly_staff AFTER INSERT OR UPDATE ON public.hourly_claims FOR EACH ROW EXECUTE FUNCTION public.notify_hourly_staff();
NOTIFY pgrst,'reload schema';

CREATE OR REPLACE FUNCTION public.hourly_view(_task uuid) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$ DECLARE t public.tasks;a public.hourly_assignments;u uuid:=auth.uid();BEGIN SELECT * INTO t FROM public.tasks WHERE id=_task;IF u IS NULL OR t.pricing_type<>'hourly' OR (u IS DISTINCT FROM t.client_id AND u IS DISTINCT FROM t.locked_by AND NOT public.is_admin()) THEN RAISE EXCEPTION 'Hourly task not available';END IF;PERFORM public.hourly_sync(t.id);SELECT * INTO a FROM public.hourly_assignments WHERE task_id=t.id;SELECT * INTO t FROM public.tasks WHERE id=t.id;
RETURN jsonb_build_object('task',to_jsonb(t),'assignment',to_jsonb(a)-'project_id','now',now(),'seconds',public.hourly_seconds(t.id),'cutoff',public.hourly_cutoff(t.id),'sessions',coalesce((SELECT jsonb_agg(to_jsonb(e) ORDER BY started_at) FROM public.task_time_entries e WHERE task_id=t.id),'[]'),'extensions',coalesce((SELECT jsonb_agg(to_jsonb(e) ORDER BY created_at) FROM public.hourly_extensions e WHERE task_id=t.id),'[]'),'claim',(SELECT to_jsonb(c) FROM public.hourly_claims c WHERE task_id=t.id),'payments',coalesce((SELECT jsonb_agg(to_jsonb(p) ORDER BY created_at) FROM public.hourly_payments p WHERE task_id=t.id),'[]'),'history',coalesce((SELECT jsonb_agg(to_jsonb(h) ORDER BY id) FROM public.hourly_history h WHERE task_id=t.id),'[]'),'work_files',CASE WHEN u=t.client_id OR public.is_admin() THEN public.hourly_work_files(t.id) ELSE '[]'::jsonb END,'budget',CASE WHEN u=t.client_id OR public.is_admin() THEN public.hourly_budget(a.project_id) END,'restriction',public.hourly_restriction(t.locked_by),'incidents',coalesce((SELECT jsonb_agg(to_jsonb(i)) FROM public.hourly_incidents i WHERE task_id=t.id),'[]'));END $$;
