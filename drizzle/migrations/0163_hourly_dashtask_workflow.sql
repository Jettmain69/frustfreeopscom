-- Each tasks row is one assignment, with its own private evidence. Replacement tasks share the original project's budget.
CREATE TABLE public.hourly_projects(id uuid PRIMARY KEY REFERENCES public.tasks(id),client_id uuid NOT NULL,original_budget numeric NOT NULL,budget numeric NOT NULL);
CREATE TABLE public.hourly_assignments(task_id uuid PRIMARY KEY REFERENCES public.tasks(id),project_id uuid NOT NULL REFERENCES public.hourly_projects(id),worker_id uuid,accepted_deadline timestamptz,pause_reason text,pause_note text,paused_at timestamptz,ended_at timestamptz,carried_files jsonb NOT NULL DEFAULT '[]',overdue_at timestamptz);
CREATE TABLE public.hourly_claims(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),task_id uuid NOT NULL REFERENCES public.tasks(id),state text NOT NULL DEFAULT 'worker',tracked_seconds integer NOT NULL DEFAULT 0,hours numeric,amount numeric NOT NULL DEFAULT 0,reserve numeric NOT NULL DEFAULT 0,approved numeric NOT NULL DEFAULT 0,summary text,evidence text,url text,file_path text,difference_note text,filed_at timestamptz,review_by timestamptz,case_at timestamptz,case_reason text,contested numeric,decision_note text,decided_by uuid,decided_at timestamptz,UNIQUE(task_id),CHECK(state IN ('worker','client','admin','decided')),CHECK(amount>=0 AND reserve>=0 AND approved>=0 AND reserve+approved<=amount));
CREATE TABLE public.hourly_extensions(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),task_id uuid NOT NULL REFERENCES public.tasks(id),by_user uuid NOT NULL,extra_hours numeric,new_deadline timestamptz,hours_state text,deadline_state text,reason text,created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE public.hourly_incidents(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),task_id uuid NOT NULL REFERENCES public.tasks(id),worker_id uuid NOT NULL,deadline timestamptz NOT NULL,attribution text NOT NULL DEFAULT 'unreviewed',confirmed_at timestamptz,note text,reviewed_by uuid,UNIQUE(task_id,deadline),CHECK(attribution IN ('unreviewed','worker','client','extension','no_fault')));
CREATE TABLE public.hourly_history(id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,task_id uuid NOT NULL REFERENCES public.tasks(id),kind text NOT NULL,actor_id uuid,detail jsonb NOT NULL DEFAULT '{}',created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE public.hourly_payments(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),created_at timestamptz NOT NULL DEFAULT now(),claim_id uuid NOT NULL REFERENCES public.hourly_claims(id),task_id uuid NOT NULL REFERENCES public.tasks(id),kind text NOT NULL,amount numeric NOT NULL,client_fee numeric NOT NULL,worker_fee numeric NOT NULL,state text NOT NULL DEFAULT 'pending',attempts integer NOT NULL DEFAULT 0,reference text UNIQUE,paid_at timestamptz,received numeric,UNIQUE(claim_id,kind),CHECK(amount>=1),CHECK(state IN ('pending','processing','failed','paid')));
CREATE INDEX hourly_assignments_project ON public.hourly_assignments(project_id);
CREATE INDEX hourly_assignments_worker ON public.hourly_assignments(worker_id);
CREATE INDEX hourly_projects_client ON public.hourly_projects(client_id);
CREATE INDEX hourly_claims_state ON public.hourly_claims(state,review_by);
CREATE INDEX hourly_extensions_task ON public.hourly_extensions(task_id);
CREATE INDEX hourly_incidents_worker ON public.hourly_incidents(worker_id,deadline);
CREATE INDEX hourly_history_task ON public.hourly_history(task_id,id);
CREATE INDEX hourly_payments_task ON public.hourly_payments(task_id,state);
DO $$ DECLARE n text; BEGIN FOREACH n IN ARRAY ARRAY['hourly_projects','hourly_assignments','hourly_claims','hourly_extensions','hourly_incidents','hourly_history','hourly_payments'] LOOP EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY',n); EXECUTE format('REVOKE ALL ON public.%I FROM PUBLIC,anon,authenticated',n); EXECUTE format('GRANT ALL ON public.%I TO service_role',n); END LOOP; END $$;
CREATE TRIGGER preserve_hourly_history BEFORE UPDATE OR DELETE ON public.hourly_history FOR EACH ROW EXECUTE FUNCTION public.preserve_audit_evidence();
CREATE TRIGGER preserve_hourly_history_truncate BEFORE TRUNCATE ON public.hourly_history FOR EACH STATEMENT EXECUTE FUNCTION public.preserve_audit_evidence();
CREATE TRIGGER preserve_hourly_claims BEFORE DELETE ON public.hourly_claims FOR EACH ROW EXECUTE FUNCTION public.preserve_audit_evidence();
CREATE TRIGGER preserve_hourly_payments BEFORE DELETE ON public.hourly_payments FOR EACH ROW EXECUTE FUNCTION public.preserve_audit_evidence();
CREATE TRIGGER ring_hourly_history AFTER INSERT ON public.hourly_history FOR EACH ROW EXECUTE FUNCTION public.ring_users('@task','@staff');
CREATE TRIGGER ring_hourly_claims AFTER INSERT OR UPDATE ON public.hourly_claims FOR EACH ROW EXECUTE FUNCTION public.ring_users('@task','@staff');
CREATE TRIGGER ring_hourly_extensions AFTER INSERT OR UPDATE ON public.hourly_extensions FOR EACH ROW EXECUTE FUNCTION public.ring_users('@task');
CREATE UNIQUE INDEX task_timer_one_running ON public.task_time_entries(task_id) WHERE ended_at IS NULL;
ALTER TABLE public.earnings_ledger DROP CONSTRAINT earnings_ledger_type_check;
ALTER TABLE public.earnings_ledger ADD CONSTRAINT earnings_ledger_type_check CHECK(type IN ('credit','hourly_award'));
-- New messages reuse the existing task-notification delivery, without expanding notification kinds.
CREATE FUNCTION public.hourly_notice(_task uuid,_kind text,_detail jsonb,_recipient uuid DEFAULT NULL) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$ BEGIN
INSERT INTO public.hourly_history(task_id,kind,actor_id,detail) VALUES(_task,_kind,auth.uid(),_detail);
IF _recipient IS NOT NULL THEN INSERT INTO public.worker_notifications(worker_id,task_id,kind,title,body) SELECT _recipient,id,'budget_proposed',title,left(coalesce(_detail->>'message',replace(_kind,'_',' ')),500) FROM public.tasks WHERE id=_task ON CONFLICT(worker_id,task_id,kind) DO UPDATE SET body=excluded.body,read_at=NULL,cleared_at=NULL,created_at=now(); END IF; END $$;
CREATE FUNCTION public.hourly_ensure(_task uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$ DECLARE t public.tasks; BEGIN
IF EXISTS(SELECT FROM public.hourly_assignments WHERE task_id=_task) THEN RETURN; END IF;
SELECT * INTO t FROM public.tasks WHERE id=_task AND pricing_type='hourly'; IF NOT FOUND THEN RETURN; END IF;
INSERT INTO public.hourly_projects VALUES(t.id,t.client_id,round(t.hourly_rate*t.max_hours,2),round(t.hourly_rate*t.max_hours,2)) ON CONFLICT DO NOTHING;
INSERT INTO public.hourly_assignments(task_id,project_id,worker_id,accepted_deadline) VALUES(t.id,t.id,t.locked_by,CASE WHEN t.locked_by IS NOT NULL THEN t.deadline END) ON CONFLICT DO NOTHING; END $$;
CREATE FUNCTION public.hourly_cutoff(_task uuid) RETURNS timestamptz LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
SELECT greatest(e.started_at,least(t.deadline,e.started_at+make_interval(secs=>greatest(0,t.max_hours*3600-coalesce((SELECT sum(extract(epoch FROM ended_at-started_at)) FROM public.task_time_entries WHERE task_id=t.id AND ended_at IS NOT NULL),0))::float8))) FROM public.tasks t JOIN public.task_time_entries e ON e.task_id=t.id AND e.ended_at IS NULL WHERE t.id=_task $$;
CREATE FUNCTION public.hourly_seconds(_task uuid) RETURNS integer LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$ SELECT floor(coalesce(sum(extract(epoch FROM coalesce(ended_at,greatest(started_at,least(now(),public.hourly_cutoff(_task))))-started_at)),0))::integer FROM public.task_time_entries WHERE task_id=_task $$;
CREATE FUNCTION public.hourly_budget(_project uuid) RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
WITH c AS(SELECT coalesce(sum(c.approved),0) approved,coalesce(sum(c.reserve),0) reserved FROM public.hourly_claims c JOIN public.hourly_assignments a ON a.task_id=c.task_id WHERE a.project_id=_project),a AS(SELECT coalesce(sum(round(t.hourly_rate*t.max_hours,2)) FILTER(WHERE t.status::text IN ('locked','agreement_pending')),0) committed,coalesce(sum(round(t.hourly_rate*t.max_hours,2)) FILTER(WHERE t.status::text='open'),0) listed FROM public.hourly_assignments a JOIN public.tasks t ON t.id=a.task_id WHERE a.project_id=_project)
SELECT jsonb_build_object('original',p.original_budget,'authorised',p.budget,'approved',c.approved,'reserved',c.reserved,'committed',a.committed,'listed',a.listed,'available',p.budget-c.approved-c.reserved-a.committed) FROM public.hourly_projects p,c,a WHERE p.id=_project $$;
CREATE FUNCTION public.hourly_sync(_task uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$ DECLARE t public.tasks;a public.hourly_assignments;c public.hourly_claims;cut timestamptz; BEGIN
SELECT * INTO t FROM public.tasks WHERE id=_task FOR UPDATE; IF t.pricing_type IS DISTINCT FROM 'hourly' THEN RETURN; END IF; PERFORM public.hourly_ensure(t.id); SELECT * INTO a FROM public.hourly_assignments WHERE task_id=t.id FOR UPDATE;
IF t.status::text='locked' THEN cut:=public.hourly_cutoff(t.id); IF cut<=now() THEN UPDATE public.task_time_entries SET ended_at=greatest(started_at,cut) WHERE task_id=t.id AND ended_at IS NULL; UPDATE public.hourly_assignments SET pause_reason=CASE WHEN t.deadline<=cut THEN 'deadline' ELSE 'cap' END,paused_at=cut WHERE task_id=t.id; END IF;
IF t.deadline<=now() AND a.overdue_at IS DISTINCT FROM t.deadline THEN UPDATE public.hourly_assignments SET overdue_at=t.deadline WHERE task_id=t.id; IF a.accepted_deadline IS NOT NULL THEN INSERT INTO public.hourly_incidents(task_id,worker_id,deadline) VALUES(t.id,t.locked_by,t.deadline) ON CONFLICT DO NOTHING; END IF;
PERFORM public.hourly_notice(t.id,'overdue',jsonb_build_object('deadline',t.deadline,'message','The delivery deadline has passed. Billing stopped; the worker may still submit. The client can extend the deadline or end and reopen this assignment.'),t.client_id);
PERFORM public.hourly_notice(t.id,'overdue_notice',jsonb_build_object('message','The delivery deadline has passed. Billing stopped; you may still submit or request a later deadline.'),t.locked_by); END IF; END IF;
SELECT * INTO c FROM public.hourly_claims WHERE task_id=t.id FOR UPDATE; IF c.state IN ('client','worker') AND c.review_by<=now() THEN UPDATE public.hourly_claims SET state='admin',case_at=now(),case_reason=CASE WHEN c.state='worker' THEN 'waiting_worker' ELSE 'timeout' END WHERE id=c.id;
PERFORM public.hourly_notice(t.id,'admin_review',jsonb_build_object('message','Awaiting admin review: the 48-hour response window ended. Nothing was automatically paid or forfeited.'),t.client_id);
PERFORM public.hourly_notice(t.id,'admin_review_notice',jsonb_build_object('message','Awaiting admin review: the 48-hour response window ended. Your claim remains reserved.'),t.locked_by); END IF; END $$;
CREATE FUNCTION public.sync_hourly_work() RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$ DECLARE r record;n integer:=0;u uuid:=auth.uid(); BEGIN
FOR r IN SELECT t.id FROM public.tasks t WHERE t.pricing_type='hourly' AND (u IS NULL OR public.is_admin() OR u IN(t.client_id,t.locked_by)) AND (t.status::text='locked' AND (t.deadline<=now() OR public.hourly_cutoff(t.id)<=now()) OR EXISTS(SELECT FROM public.hourly_claims c WHERE c.task_id=t.id AND c.state IN ('worker','client') AND c.review_by<=now())) ORDER BY t.id LOOP PERFORM public.hourly_sync(r.id); n:=n+1; END LOOP; RETURN n; END $$;
CREATE FUNCTION public.hourly_timer(_task uuid,_action text,_reason text DEFAULT NULL,_note text DEFAULT NULL) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$ DECLARE t public.tasks;a public.hourly_assignments;n text:=nullif(btrim(_note),'');BEGIN
SELECT * INTO t FROM public.tasks WHERE id=_task FOR UPDATE; IF auth.uid() IS NULL OR t.locked_by IS DISTINCT FROM auth.uid() OR t.pricing_type<>'hourly' THEN RAISE EXCEPTION 'This is not your hourly task'; END IF; PERFORM public.hourly_sync(t.id);SELECT * INTO a FROM public.hourly_assignments WHERE task_id=t.id;
IF t.status::text<>'locked' THEN RAISE EXCEPTION 'This assignment is not open'; END IF;
IF _action='start' THEN IF EXISTS(SELECT FROM public.task_time_entries WHERE task_id=t.id AND ended_at IS NULL) THEN RETURN; END IF; IF t.deadline<=now() OR public.hourly_seconds(t.id)>=t.max_hours*3600 THEN RAISE EXCEPTION 'A limit has been reached. Submit work or request extra hours/a later deadline.'; END IF;
INSERT INTO public.task_time_entries(task_id,worker_id) VALUES(t.id,t.locked_by);UPDATE public.hourly_assignments SET pause_reason=NULL,pause_note=NULL,paused_at=NULL WHERE task_id=t.id;PERFORM public.hourly_notice(t.id,'started','{}');
ELSIF _action='pause' THEN IF _reason IS NULL OR _reason NOT IN ('break','waiting_client') THEN RAISE EXCEPTION 'Choose On break or Waiting on client'; END IF;IF _reason='waiting_client' AND (n IS NULL OR length(n) NOT BETWEEN 5 AND 500) THEN RAISE EXCEPTION 'Explain what you need from the client (5 to 500 characters)'; END IF;IF a.pause_reason=_reason AND a.pause_note IS NOT DISTINCT FROM n THEN RETURN; END IF;
UPDATE public.task_time_entries SET ended_at=greatest(started_at,least(now(),public.hourly_cutoff(t.id))) WHERE task_id=t.id AND ended_at IS NULL;UPDATE public.hourly_assignments SET pause_reason=_reason,pause_note=n,paused_at=now() WHERE task_id=t.id;
PERFORM public.hourly_notice(t.id,'paused',jsonb_build_object('reason',_reason,'note',n,'message','Worker paused: '||coalesce(n,'On break')),CASE WHEN _reason='waiting_client' THEN t.client_id END);
ELSE RAISE EXCEPTION 'Choose start or pause'; END IF;END $$;
CREATE OR REPLACE FUNCTION public.set_task_timer(_task_id uuid,_running boolean) RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path='' AS $$ SELECT public.hourly_timer(_task_id,CASE WHEN _running THEN 'start' ELSE 'pause' END,CASE WHEN _running THEN NULL ELSE 'break' END) $$;
CREATE OR REPLACE FUNCTION public.sync_hourly_timer() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$ BEGIN IF NEW.pricing_type<>'hourly' THEN RETURN NEW; END IF;PERFORM public.hourly_ensure(NEW.id); IF NEW.status::text='locked' AND OLD.status::text IN ('open','agreement_pending') THEN UPDATE public.hourly_assignments SET worker_id=NEW.locked_by,accepted_deadline=NEW.deadline WHERE task_id=NEW.id;PERFORM 1 FROM public.hourly_projects WHERE id=(SELECT project_id FROM public.hourly_assignments WHERE task_id=NEW.id) FOR UPDATE;IF (public.hourly_budget((SELECT project_id FROM public.hourly_assignments WHERE task_id=NEW.id))->>'available')::numeric<0 THEN RAISE EXCEPTION 'The shared budget cannot cover this assignment';END IF;END IF; RETURN NEW;END $$;
CREATE OR REPLACE FUNCTION public.hourly_task_rules() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$ BEGIN
IF NEW.pricing_type IS DISTINCT FROM OLD.pricing_type OR NEW.hourly_rate IS DISTINCT FROM OLD.hourly_rate OR (NEW.max_hours IS DISTINCT FROM OLD.max_hours AND current_setting('ffo.hourly_change',true) IS DISTINCT FROM 'on') THEN RAISE EXCEPTION 'The pricing of a posted task cannot be changed'; END IF;IF NEW.pricing_type<>'hourly' THEN RETURN NEW;END IF;
IF OLD.status::text='locked' AND NEW.status::text<>'locked' THEN IF NEW.status::text NOT IN ('submitted','disputed','assignment_ended') THEN RAISE EXCEPTION 'End hourly work through Hours and payment so recorded time remains protected'; END IF; UPDATE public.task_time_entries SET ended_at=greatest(started_at,least(now(),public.hourly_cutoff(NEW.id))) WHERE task_id=NEW.id AND ended_at IS NULL;END IF;
IF OLD.status::text='locked' AND NEW.status::text='submitted' AND NEW.hours_worked IS NULL THEN RAISE EXCEPTION 'Enter the hours you worked before submitting';END IF;
IF NEW.status::text='locked' THEN NEW.lock_expires_at:=NEW.deadline;END IF;
IF NEW.status::text='approved' AND OLD.status::text<>'approved' AND (NEW.paid_at IS NULL OR NEW.hourly_charge_status IS DISTINCT FROM 'paid') THEN RAISE EXCEPTION 'Hourly work completes only after payment confirmation';END IF; RETURN NEW;END $$;
CREATE FUNCTION public.hourly_restriction(_worker uuid) RETURNS timestamptz LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$ SELECT max(greatest(a.confirmed_at,b.confirmed_at))+interval '7 days' FROM public.hourly_incidents a JOIN public.hourly_incidents b ON a.worker_id=b.worker_id AND (b.deadline,b.id)<(a.deadline,a.id) AND a.deadline-b.deadline<=interval '30 days' WHERE a.worker_id=_worker AND a.attribution='worker' AND b.attribution='worker' $$;
CREATE FUNCTION public.hourly_acceptance_guard() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$ DECLARE w uuid;tid uuid;BEGIN IF TG_TABLE_NAME='tasks' THEN IF NEW.locked_by IS NULL OR NEW.locked_by IS NOT DISTINCT FROM OLD.locked_by THEN RETURN NEW;END IF;w:=NEW.locked_by;tid:=NEW.id; ELSE w:=NEW.worker_id;tid:=NEW.task_id;END IF;
IF public.hourly_restriction(w)>now() AND EXISTS(SELECT FROM public.tasks WHERE id=tid AND public.task_is_urgent(urgent,deadline,created_at)) THEN RAISE EXCEPTION 'New urgent Dashtasks are restricted until % UTC. Current work and payouts are unaffected.',public.hourly_restriction(w);END IF;RETURN NEW;END $$;
CREATE TRIGGER hourly_acceptance_guard BEFORE UPDATE ON public.tasks FOR EACH ROW EXECUTE FUNCTION public.hourly_acceptance_guard();
CREATE TRIGGER hourly_acceptance_guard BEFORE INSERT ON public.task_negotiations FOR EACH ROW EXECUTE FUNCTION public.hourly_acceptance_guard();
CREATE TRIGGER hourly_acceptance_guard BEFORE INSERT ON public.fixed_applications FOR EACH ROW EXECUTE FUNCTION public.hourly_acceptance_guard();
CREATE FUNCTION public.admin_hourly_incident(_id uuid,_attribution text,_note text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$ DECLARE i public.hourly_incidents;r timestamptz;BEGIN IF NOT public.is_admin() THEN RAISE EXCEPTION 'Admins only';END IF;IF _attribution IS NULL OR _attribution NOT IN ('worker','client','extension','no_fault') OR length(btrim(coalesce(_note,''))) NOT BETWEEN 5 AND 1000 THEN RAISE EXCEPTION 'Choose the cause and record a reason';END IF;SELECT * INTO i FROM public.hourly_incidents WHERE id=_id;IF NOT FOUND THEN RAISE EXCEPTION 'Incident not found';END IF;PERFORM 1 FROM public.profiles WHERE user_id=i.worker_id FOR UPDATE;IF i.attribution=_attribution AND i.note=_note THEN RETURN;END IF;
UPDATE public.hourly_incidents SET attribution=_attribution,note=_note,reviewed_by=auth.uid(),confirmed_at=CASE WHEN _attribution='worker' THEN coalesce(confirmed_at,now()) END WHERE id=i.id;r:=public.hourly_restriction(i.worker_id);
PERFORM public.hourly_notice(i.task_id,'reliability_reviewed',jsonb_build_object('attribution',_attribution,'note',_note,'message',CASE WHEN r>now() THEN 'Two confirmed missed deadlines within 30 days: new urgent Dashtasks restricted for 7 days, until '||r::text WHEN _attribution='worker' THEN 'A worker-caused missed deadline was confirmed. This is a warning; a second within 30 days restricts new urgent Dashtasks for 7 days.' ELSE 'The attribution was updated. This missed deadline does not count against you.' END),i.worker_id);END $$;
CREATE FUNCTION public.hourly_change(_task uuid,_extra numeric,_deadline timestamptz,_reason text) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$ DECLARE t public.tasks;rid uuid;BEGIN SELECT * INTO t FROM public.tasks WHERE id=_task FOR UPDATE;IF auth.uid() IS NULL OR t.pricing_type<>'hourly' OR t.status::text<>'locked' OR auth.uid() NOT IN(t.client_id,t.locked_by) THEN RAISE EXCEPTION 'Open hourly assignment required';END IF;PERFORM public.hourly_sync(t.id);
IF _extra IS NOT NULL AND (auth.uid()<>t.locked_by OR _extra::text IN ('NaN','Infinity','-Infinity') OR _extra<0.25 OR _extra<>round(_extra,2)) THEN RAISE EXCEPTION 'Extra hours must be at least 0.25';END IF;
IF _deadline IS NOT NULL AND (_deadline<=now() OR _deadline<=t.deadline OR _deadline::text IN ('infinity','-infinity')) THEN RAISE EXCEPTION 'Choose a later future deadline';END IF;
IF _extra IS NULL AND _deadline IS NULL THEN RAISE EXCEPTION 'Choose extra hours or a later deadline';END IF;
IF length(btrim(coalesce(_reason,''))) NOT BETWEEN 5 AND 1000 THEN RAISE EXCEPTION 'Explain the change (5 to 1000 characters)';END IF;
IF auth.uid()=t.client_id AND t.deadline IS NOT NULL THEN UPDATE public.tasks SET deadline=_deadline,lock_expires_at=_deadline WHERE id=t.id;UPDATE public.hourly_assignments SET accepted_deadline=_deadline,overdue_at=NULL WHERE task_id=t.id;PERFORM public.hourly_notice(t.id,'deadline_extended',jsonb_build_object('deadline',_deadline,'message','The client extended the delivery deadline. Resume when both limits allow.'),t.locked_by);RETURN NULL;END IF;
IF EXISTS(SELECT FROM public.hourly_extensions WHERE task_id=t.id AND (hours_state='pending' OR deadline_state='pending')) THEN RAISE EXCEPTION 'A request is already pending';END IF;
INSERT INTO public.hourly_extensions(task_id,by_user,extra_hours,new_deadline,hours_state,deadline_state,reason) VALUES(t.id,auth.uid(),_extra,_deadline,CASE WHEN _extra IS NOT NULL THEN 'pending' END,CASE WHEN _deadline IS NOT NULL THEN 'pending' END,_reason) RETURNING id INTO rid;
PERFORM public.hourly_notice(t.id,'change_requested',jsonb_build_object('extra_hours',_extra,'deadline',_deadline,'note',_reason,'message','An hours/deadline change needs your answer. Current limits remain in force.'),CASE WHEN auth.uid()=t.client_id THEN t.locked_by ELSE t.client_id END);RETURN rid;END $$;
CREATE FUNCTION public.hourly_decide_change(_id uuid,_part text,_approve boolean,_increase numeric DEFAULT 0) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$ DECLARE r public.hourly_extensions;t public.tasks;p uuid;add numeric;b jsonb;BEGIN SELECT * INTO r FROM public.hourly_extensions WHERE id=_id;SELECT * INTO t FROM public.tasks WHERE id=r.task_id FOR UPDATE;SELECT * INTO r FROM public.hourly_extensions WHERE id=_id FOR UPDATE;IF auth.uid() IS NULL OR _approve IS NULL OR t.status::text<>'locked' OR auth.uid() IS DISTINCT FROM (CASE WHEN r.by_user=t.locked_by THEN t.client_id ELSE t.locked_by END) THEN RAISE EXCEPTION 'Only the other participant can answer';END IF;PERFORM public.hourly_sync(t.id);
IF _part='hours' THEN IF r.hours_state<>'pending' THEN RAISE EXCEPTION 'Already answered';END IF;IF _approve THEN SELECT project_id INTO p FROM public.hourly_assignments WHERE task_id=t.id;PERFORM 1 FROM public.hourly_projects WHERE id=p FOR UPDATE;b:=public.hourly_budget(p);add:=greatest(0,round(t.hourly_rate*(t.max_hours+r.extra_hours),2)-round(t.hourly_rate*t.max_hours,2)-(b->>'available')::numeric);IF _increase IS DISTINCT FROM add THEN RAISE EXCEPTION 'Explicit budget increase approval required: $%',add;END IF;UPDATE public.hourly_projects SET budget=budget+add WHERE id=p;PERFORM set_config('ffo.hourly_change','on',true);UPDATE public.tasks SET max_hours=max_hours+r.extra_hours WHERE id=t.id;PERFORM set_config('ffo.hourly_change','',true);END IF;UPDATE public.hourly_extensions SET hours_state=CASE WHEN _approve THEN 'approved' ELSE 'declined' END WHERE id=r.id;
ELSIF _part='deadline' THEN IF r.deadline_state<>'pending' THEN RAISE EXCEPTION 'Already answered';END IF;IF _approve THEN IF r.new_deadline<=now() OR r.new_deadline<=t.deadline THEN RAISE EXCEPTION 'Requested deadline is no longer valid';END IF;UPDATE public.tasks SET deadline=r.new_deadline,lock_expires_at=r.new_deadline WHERE id=t.id;UPDATE public.hourly_assignments SET accepted_deadline=r.new_deadline,overdue_at=NULL WHERE task_id=t.id;END IF;UPDATE public.hourly_extensions SET deadline_state=CASE WHEN _approve THEN 'approved' ELSE 'declined' END WHERE id=r.id;
ELSE RAISE EXCEPTION 'Choose hours or deadline';END IF;PERFORM public.hourly_notice(t.id,'change_decided',jsonb_build_object('part',_part,'approved',_approve,'hours',r.extra_hours,'deadline',r.new_deadline,'increase',add,'message','The requested '||_part||' change was '||CASE WHEN _approve THEN 'approved.' ELSE 'declined.' END),r.by_user);END $$;
CREATE FUNCTION public.hourly_submit(_task uuid,_hours numeric,_summary text,_evidence text DEFAULT NULL,_url text DEFAULT NULL,_file text DEFAULT NULL,_difference text DEFAULT NULL) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$ DECLARE t public.tasks;a public.hourly_assignments;c public.hourly_claims;sec integer;amt numeric;b jsonb;cid uuid;BEGIN SELECT * INTO t FROM public.tasks WHERE id=_task FOR UPDATE;IF auth.uid() IS NULL OR t.locked_by IS DISTINCT FROM auth.uid() OR t.pricing_type<>'hourly' THEN RAISE EXCEPTION 'Your hourly assignment is required';END IF;PERFORM public.hourly_sync(t.id);SELECT * INTO a FROM public.hourly_assignments WHERE task_id=t.id;
IF t.status::text NOT IN ('locked','assignment_ended','disputed') THEN RAISE EXCEPTION 'Work already submitted or closed';END IF;SELECT * INTO c FROM public.hourly_claims WHERE task_id=t.id FOR UPDATE;IF c.filed_at IS NOT NULL OR c.state='decided' THEN RAISE EXCEPTION 'Claim already filed or decided';END IF;
sec:=public.hourly_seconds(t.id);IF _hours IS NULL OR _hours::text IN ('NaN','Infinity','-Infinity') OR _hours<0 OR (_hours=0 AND t.status::text='locked') OR _hours>t.max_hours OR _hours<>round(_hours,2) THEN RAISE EXCEPTION 'Claimed hours must be within the approved cap';END IF;amt:=round(_hours*t.hourly_rate,2);IF amt>0 AND amt<1 THEN RAISE EXCEPTION 'Minimum billable amount is $1';END IF;
IF length(btrim(coalesce(_summary,''))) NOT BETWEEN 1 AND 5000 THEN RAISE EXCEPTION 'A work summary is required';END IF;
IF nullif(btrim(_url),'') IS NULL AND nullif(btrim(_file),'') IS NULL AND length(btrim(coalesce(_evidence,'')))<20 THEN RAISE EXCEPTION 'Add a link, file or session note of at least 20 characters';END IF;
IF nullif(btrim(_url),'') IS NOT NULL AND (NOT public.is_secure_link(_url) OR length(_url)>500) THEN RAISE EXCEPTION 'Use a secure https link';END IF;
IF _file IS NOT NULL AND (split_part(_file,'/',1)<>t.id::text OR length(_file)>500) THEN RAISE EXCEPTION 'Invalid file';END IF;
IF abs(_hours-round(sec/3600.0,2))>0.01 AND length(btrim(coalesce(_difference,'')))<10 THEN RAISE EXCEPTION 'Explain the difference between claimed and tracked hours (at least 10 characters)';END IF;
PERFORM 1 FROM public.hourly_projects WHERE id=a.project_id FOR UPDATE;IF t.status::text<>'locked' THEN b:=public.hourly_budget(a.project_id);IF amt>coalesce(c.reserve,0)+greatest(0,(b->>'available')::numeric-(b->>'listed')::numeric) THEN RAISE EXCEPTION 'The project budget cannot cover this claim. Explain any further time to the team.';END IF;END IF;
IF t.status::text='locked' THEN UPDATE public.tasks SET hours_worked=_hours,status='submitted',revision_note=NULL WHERE id=t.id;INSERT INTO public.submissions(task_id,worker_id,deliverable_text,deliverable_url,deliverable_file_path) VALUES(t.id,t.locked_by,_summary||coalesce(E'\n'||_evidence,''),nullif(_url,''),_file);ELSE UPDATE public.tasks SET hours_worked=_hours WHERE id=t.id;END IF;
INSERT INTO public.hourly_claims(task_id,state,tracked_seconds,hours,amount,reserve,summary,evidence,url,file_path,difference_note,filed_at,review_by,case_at,case_reason) VALUES(t.id,CASE WHEN t.status::text='disputed' THEN 'admin' ELSE 'client' END,sec,_hours,amt,amt,_summary,_evidence,nullif(_url,''),_file,_difference,now(),now()+interval '48 hours',CASE WHEN t.status::text='disputed' THEN now() END,CASE WHEN t.status::text='disputed' THEN 'dispute' END)
ON CONFLICT(task_id) DO UPDATE SET state=excluded.state,tracked_seconds=excluded.tracked_seconds,hours=excluded.hours,amount=excluded.amount,reserve=excluded.reserve,summary=excluded.summary,evidence=excluded.evidence,url=excluded.url,file_path=excluded.file_path,difference_note=excluded.difference_note,filed_at=now(),review_by=excluded.review_by RETURNING id INTO cid;
IF amt=0 THEN UPDATE public.hourly_claims SET state='decided',reserve=0,decision_note='Worker confirmed no billable hours',decided_at=now(),decided_by=auth.uid() WHERE id=cid;END IF;
PERFORM public.hourly_notice(t.id,'submitted',jsonb_build_object('hours',_hours,'tracked',sec,'amount',amt,'message','Work and claimed hours are ready. Review by '||(now()+interval '48 hours')::text||'. Silence sends the claim to admin, never automatic payment.'),t.client_id);RETURN cid;END $$;
CREATE FUNCTION public.hourly_make_payment(_claim uuid,_kind text,_amount numeric) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$ DECLARE c public.hourly_claims;pid uuid;BEGIN SELECT * INTO c FROM public.hourly_claims WHERE id=_claim;INSERT INTO public.hourly_payments(claim_id,task_id,kind,amount,client_fee,worker_fee) VALUES(c.id,c.task_id,_kind,_amount,public.task_marketplace_fee(_amount),public.task_marketplace_fee(_amount)) ON CONFLICT(claim_id,kind) DO UPDATE SET kind=excluded.kind RETURNING id INTO pid;UPDATE public.tasks SET hours_approved_at=coalesce(hours_approved_at,now()),hourly_charge_status='pending' WHERE id=c.task_id;RETURN pid;END $$;
CREATE FUNCTION public.hourly_review(_claim uuid,_action text,_reason text DEFAULT NULL,_contested numeric DEFAULT NULL) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$ DECLARE c public.hourly_claims;t public.tasks;pid uuid;amt numeric;BEGIN SELECT * INTO c FROM public.hourly_claims WHERE id=_claim;SELECT * INTO t FROM public.tasks WHERE id=c.task_id FOR UPDATE;SELECT * INTO c FROM public.hourly_claims WHERE id=_claim FOR UPDATE;IF auth.uid() IS NULL OR t.client_id IS DISTINCT FROM auth.uid() THEN RAISE EXCEPTION 'Task client only';END IF;
IF _action='approve' AND c.state='decided' AND c.approved=c.amount THEN SELECT id INTO pid FROM public.hourly_payments WHERE claim_id=c.id AND kind='approval';RETURN pid;END IF;
IF _action IN ('approve','dispute') AND (c.state<>'client' OR c.review_by<=now()) THEN RAISE EXCEPTION 'This claim is not awaiting your review; the 48-hour window may have ended';END IF;
IF _action='approve' THEN UPDATE public.hourly_claims SET state='decided',approved=amount,reserve=0,decided_at=now(),decided_by=auth.uid() WHERE id=c.id;pid:=public.hourly_make_payment(c.id,'approval',c.amount);
ELSIF _action='dispute' THEN IF length(btrim(coalesce(_reason,''))) NOT BETWEEN 10 AND 2000 OR _contested IS NULL OR _contested::text IN ('NaN','Infinity','-Infinity') OR _contested<=0 OR _contested>c.amount OR _contested<>round(_contested,2) OR (c.amount-_contested>0 AND c.amount-_contested<1) THEN RAISE EXCEPTION 'Give a reason and a valid contested amount; any undisputed part must be at least $1';END IF;UPDATE public.hourly_claims SET state='admin',case_at=now(),case_reason='dispute',contested=_contested,decision_note=_reason WHERE id=c.id;
ELSIF _action='undisputed' THEN SELECT id INTO pid FROM public.hourly_payments WHERE claim_id=c.id AND kind='undisputed';IF FOUND THEN RETURN pid;END IF;amt:=c.amount-c.contested;IF c.state<>'admin' OR c.case_reason<>'dispute' OR coalesce(amt,0)<1 THEN RAISE EXCEPTION 'No undisputed amount';END IF;UPDATE public.hourly_claims SET approved=amt,reserve=contested WHERE id=c.id;pid:=public.hourly_make_payment(c.id,'undisputed',amt);
ELSE RAISE EXCEPTION 'Invalid action';END IF;PERFORM public.hourly_notice(t.id,_action,jsonb_build_object('amount',c.amount,'contested',_contested,'note',_reason,'message','The client answered the hours claim: '||_action||'. Approved earnings are credited only after payment confirmation.'),t.locked_by);RETURN pid;END $$;
CREATE FUNCTION public.admin_hourly_award(_claim uuid,_award numeric,_reason text) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$ DECLARE c public.hourly_claims;t public.tasks;pid uuid;BEGIN IF NOT public.is_admin() THEN RAISE EXCEPTION 'Admins only';END IF;SELECT * INTO c FROM public.hourly_claims WHERE id=_claim;SELECT * INTO t FROM public.tasks WHERE id=c.task_id FOR UPDATE;SELECT * INTO c FROM public.hourly_claims WHERE id=_claim FOR UPDATE;PERFORM 1 FROM public.hourly_projects WHERE id=(SELECT project_id FROM public.hourly_assignments WHERE task_id=t.id) FOR UPDATE;
IF c.state<>'admin' THEN RAISE EXCEPTION 'Case already decided or not with admin';END IF;IF _award IS NULL OR _award::text IN ('NaN','Infinity','-Infinity') OR _award<0 OR _award>c.reserve OR _award<>round(_award,2) OR (_award>0 AND _award<1) OR length(btrim(coalesce(_reason,''))) NOT BETWEEN 10 AND 2000 THEN RAISE EXCEPTION 'Award within the reserved amount and record a reason';END IF;
UPDATE public.hourly_claims SET state='decided',approved=approved+_award,reserve=0,decision_note=_reason,decided_by=auth.uid(),decided_at=now() WHERE id=c.id;IF _award>0 THEN pid:=public.hourly_make_payment(c.id,'award',_award);END IF;
IF c.approved+_award=0 AND t.status::text IN ('submitted','disputed') THEN UPDATE public.tasks SET status='resolved' WHERE id=t.id;END IF;
PERFORM public.hourly_notice(t.id,'admin_decision',jsonb_build_object('award',_award,'released',c.reserve-_award,'note',_reason,'message','Admin decided the hours claim. Award: $'||_award::text||'. Reason: '||left(_reason,300)),t.locked_by);PERFORM public.hourly_notice(t.id,'client_decision',jsonb_build_object('message','Admin decided the hours claim. Award: $'||_award::text||'. Reason: '||left(_reason,300)),t.client_id);RETURN pid;END $$;
CREATE FUNCTION public.hourly_end(_task uuid,_note text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$ DECLARE t public.tasks;sec integer;amt numeric;BEGIN SELECT * INTO t FROM public.tasks WHERE id=_task FOR UPDATE;IF auth.uid() IS NULL OR t.client_id IS DISTINCT FROM auth.uid() OR t.pricing_type<>'hourly' THEN RAISE EXCEPTION 'Client only';END IF;PERFORM public.hourly_sync(t.id);
IF t.status::text='submitted' THEN RAISE EXCEPTION 'The worker submitted before you ended the assignment. Review the actual submission.';END IF;IF t.status::text<>'locked' OR t.deadline IS NULL OR t.deadline>now() THEN RAISE EXCEPTION 'Only open overdue assignments can be ended';END IF;
PERFORM 1 FROM public.hourly_projects WHERE id=(SELECT project_id FROM public.hourly_assignments WHERE task_id=t.id) FOR UPDATE;UPDATE public.tasks SET status='assignment_ended' WHERE id=t.id;UPDATE public.hourly_assignments SET ended_at=now() WHERE task_id=t.id;sec:=public.hourly_seconds(t.id);amt:=round(t.hourly_rate*least(t.max_hours,round(sec/3600.0,2)),2);
INSERT INTO public.hourly_claims(task_id,tracked_seconds,amount,reserve,review_by) VALUES(t.id,sec,amt,amt,now()+interval '48 hours');PERFORM public.hourly_notice(t.id,'assignment_ended',jsonb_build_object('tracked',sec,'reserved',amt,'note',_note,'message','Assignment ended. Your recorded time is reserved, not paid. Send final handoff evidence and claimed hours within 48 hours; unresolved claims go to admin.'),t.locked_by);END $$;
CREATE FUNCTION public.hourly_reopen(_task uuid,_rate numeric,_hours numeric,_scope text,_deadline timestamptz,_increase numeric DEFAULT 0) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$ DECLARE t public.tasks;n public.tasks;p uuid;b jsonb;needed numeric;f jsonb;BEGIN SELECT * INTO t FROM public.tasks WHERE id=_task FOR UPDATE;IF auth.uid() IS NULL OR t.client_id IS DISTINCT FROM auth.uid() OR t.status::text<>'assignment_ended' OR t.pricing_type<>'hourly' THEN RAISE EXCEPTION 'End this hourly assignment before reopening';END IF;SELECT project_id INTO p FROM public.hourly_assignments WHERE task_id=t.id;PERFORM 1 FROM public.hourly_projects WHERE id=p FOR UPDATE;
IF EXISTS(SELECT FROM public.hourly_assignments a JOIN public.tasks o ON o.id=a.task_id WHERE a.project_id=p AND o.id<>t.id AND (o.status::text NOT IN ('taken_down','cancelled','assignment_ended') OR (o.status::text='assignment_ended' AND o.created_at>t.created_at))) THEN RAISE EXCEPTION 'A replacement already exists';END IF;b:=public.hourly_budget(p);needed:=greatest(0,round(_rate*_hours,2)-(b->>'available')::numeric);IF _increase IS DISTINCT FROM needed THEN RAISE EXCEPTION 'Additional labour budget needed: $%',needed;END IF;
-- Reuse posting validation and card-on-file requirements. The temporary standalone project is not created until first use.
n:=public.post_hourly_task(t.title,_scope,t.category,_rate,_hours,_deadline,t.tags,true);
SELECT coalesce(jsonb_agg(jsonb_build_object('path',m.attachment_path,'name',m.attachment_name)),'[]') INTO f FROM public.task_messages m WHERE m.task_id=t.id AND m.attachment_path IS NOT NULL;
INSERT INTO public.hourly_assignments(task_id,project_id,carried_files) VALUES(n.id,p,f);UPDATE public.hourly_projects SET budget=budget+needed WHERE id=p;PERFORM public.hourly_notice(n.id,'reopened',jsonb_build_object('previous',t.id,'increase',needed,'scope',_scope,'deadline',_deadline),NULL);RETURN n.id;END $$;
CREATE FUNCTION public.hourly_response(_claim uuid,_note text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$ DECLARE c public.hourly_claims;t public.tasks;BEGIN SELECT * INTO c FROM public.hourly_claims WHERE id=_claim;SELECT * INTO t FROM public.tasks WHERE id=c.task_id;IF auth.uid() IS NULL OR auth.uid() NOT IN(t.client_id,t.locked_by) OR c.state='decided' OR length(btrim(coalesce(_note,''))) NOT BETWEEN 5 AND 2000 THEN RAISE EXCEPTION 'Open claim and a response required';END IF;PERFORM public.hourly_notice(t.id,'response',jsonb_build_object('note',_note,'message','A participant added a response to the claim.'),CASE WHEN auth.uid()=t.client_id THEN t.locked_by ELSE t.client_id END);END $$;
CREATE FUNCTION public.hourly_view(_task uuid) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$ DECLARE t public.tasks;a public.hourly_assignments;u uuid:=auth.uid();BEGIN SELECT * INTO t FROM public.tasks WHERE id=_task;IF u IS NULL OR t.pricing_type<>'hourly' OR (u IS DISTINCT FROM t.client_id AND u IS DISTINCT FROM t.locked_by AND NOT public.is_admin()) THEN RAISE EXCEPTION 'Hourly task not available';END IF;PERFORM public.hourly_sync(t.id);SELECT * INTO a FROM public.hourly_assignments WHERE task_id=t.id;SELECT * INTO t FROM public.tasks WHERE id=t.id;
RETURN jsonb_build_object('task',to_jsonb(t),'assignment',to_jsonb(a)-'project_id','now',now(),'seconds',public.hourly_seconds(t.id),'cutoff',public.hourly_cutoff(t.id),'sessions',coalesce((SELECT jsonb_agg(to_jsonb(e) ORDER BY started_at) FROM public.task_time_entries e WHERE task_id=t.id),'[]'),'extensions',coalesce((SELECT jsonb_agg(to_jsonb(e) ORDER BY created_at) FROM public.hourly_extensions e WHERE task_id=t.id),'[]'),'claim',(SELECT to_jsonb(c) FROM public.hourly_claims c WHERE task_id=t.id),'payments',coalesce((SELECT jsonb_agg(to_jsonb(p) ORDER BY created_at) FROM public.hourly_payments p WHERE task_id=t.id),'[]'),'history',coalesce((SELECT jsonb_agg(to_jsonb(h) ORDER BY id) FROM public.hourly_history h WHERE task_id=t.id),'[]'),'budget',CASE WHEN u=t.client_id OR public.is_admin() THEN public.hourly_budget(a.project_id) END,'restriction',public.hourly_restriction(t.locked_by),'incidents',coalesce((SELECT jsonb_agg(to_jsonb(i)) FROM public.hourly_incidents i WHERE task_id=t.id),'[]'));END $$;
CREATE FUNCTION public.hourly_items(_admin boolean DEFAULT false,_page integer DEFAULT 0) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$ BEGIN IF auth.uid() IS NULL OR (_admin AND NOT public.is_admin()) THEN RAISE EXCEPTION 'Sign in required';END IF;PERFORM public.sync_hourly_work();RETURN jsonb_build_object('total',(SELECT count(*) FROM public.hourly_claims c JOIN public.tasks t ON t.id=c.task_id WHERE (_admin OR auth.uid() IN(t.client_id,t.locked_by))), 'items',coalesce((SELECT jsonb_agg(x) FROM(SELECT t.id,t.title,t.status,t.client_id,t.locked_by,c.state,c.amount,c.reserve,c.approved,c.review_by,c.case_reason FROM public.hourly_claims c JOIN public.tasks t ON t.id=c.task_id WHERE (_admin OR auth.uid() IN(t.client_id,t.locked_by)) ORDER BY c.case_at DESC NULLS LAST,c.id LIMIT 25 OFFSET greatest(0,_page)*25)x),'[]'));END $$;
CREATE FUNCTION public.hourly_carried_access(_path text) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$ SELECT EXISTS(SELECT FROM public.hourly_assignments a WHERE a.worker_id=auth.uid() AND a.carried_files @> jsonb_build_array(jsonb_build_object('path',_path))) $$;
CREATE POLICY "Hourly replacement reads carried files" ON storage.objects FOR SELECT TO authenticated USING(bucket_id='submission-files' AND public.hourly_carried_access(name));
CREATE POLICY "Ended hourly worker uploads final evidence" ON storage.objects FOR INSERT TO authenticated WITH CHECK(bucket_id='submission-files' AND (storage.foldername(name))[2]='evidence' AND EXISTS(SELECT FROM public.tasks t WHERE t.id::text=(storage.foldername(objects.name))[1] AND t.pricing_type='hourly' AND t.status::text='assignment_ended' AND auth.uid() IN(t.client_id,t.locked_by)));
-- Payment is per approval, not per assignment: a separate award cannot repeat a paid undisputed portion.
CREATE FUNCTION public.begin_hourly_payment(_id uuid,_user uuid) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$ DECLARE p public.hourly_payments;t public.tasks;m public.client_payment_methods;BEGIN SELECT * INTO p FROM public.hourly_payments WHERE id=_id;SELECT * INTO t FROM public.tasks WHERE id=p.task_id FOR UPDATE;SELECT * INTO p FROM public.hourly_payments WHERE id=_id FOR UPDATE;IF t.id IS NULL OR (_user IS DISTINCT FROM t.client_id AND NOT(p.kind='award' AND EXISTS(SELECT FROM public.user_team_roles WHERE user_id=_user))) THEN RAISE EXCEPTION 'Payment not available';END IF;IF p.state IN('paid','processing') THEN RETURN jsonb_build_object('state',p.state);END IF;
SELECT * INTO m FROM public.client_payment_methods WHERE user_id=t.client_id;IF NOT FOUND OR p.state='failed' THEN RETURN jsonb_build_object('state',CASE WHEN _user=t.client_id THEN 'checkout' ELSE 'client_action' END,'total',p.amount+p.client_fee,'title',t.title,'task_id',t.id,'user_id',t.client_id);END IF;UPDATE public.hourly_payments SET state='processing',attempts=attempts+1 WHERE id=p.id RETURNING * INTO p;RETURN jsonb_build_object('state','charge','total',p.amount+p.client_fee,'title',t.title,'task_id',t.id,'user_id',t.client_id,'attempt',p.attempts,'member_id',m.whop_member_id,'payment_method_id',m.whop_payment_method_id);END $$;
CREATE FUNCTION public.fail_hourly_payment(_id uuid) RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path='' AS $$ UPDATE public.hourly_payments SET state='failed' WHERE id=_id AND state IN ('pending','processing') $$;
CREATE FUNCTION public.settle_hourly_payment(_id uuid,_amount numeric,_reference text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$ DECLARE p public.hourly_payments;t public.tasks;c public.hourly_claims;gross numeric;fee numeric;got numeric;done boolean;BEGIN SELECT * INTO p FROM public.hourly_payments WHERE id=_id;SELECT * INTO t FROM public.tasks WHERE id=p.task_id FOR UPDATE;SELECT * INTO p FROM public.hourly_payments WHERE id=_id FOR UPDATE;
IF p.id IS NULL OR _amount IS NULL OR _amount::text IN ('NaN','Infinity','-Infinity') OR _amount<p.amount+p.client_fee OR _reference IS NULL OR _reference!~'^whop:pay_[A-Za-z0-9]+$' THEN RAISE EXCEPTION 'Valid full payment confirmation required';END IF;IF p.state='paid' THEN RETURN;END IF;UPDATE public.hourly_payments SET state='paid',paid_at=now(),received=_amount,reference=_reference WHERE id=p.id;
UPDATE public.profiles SET wallet_balance=wallet_balance+p.amount-p.worker_fee WHERE user_id=t.locked_by;IF NOT FOUND THEN RAISE EXCEPTION 'Worker profile missing';END IF;
INSERT INTO public.earnings_ledger(worker_id,task_id,amount,type,gross_amount,commission_amount,client_fee_amount,client_total_amount) VALUES(t.locked_by,t.id,p.amount-p.worker_fee,CASE WHEN p.kind='award' THEN 'hourly_award' ELSE 'credit' END,p.amount,p.worker_fee,p.client_fee,p.amount+p.client_fee);
SELECT sum(amount),sum(client_fee),sum(received) INTO gross,fee,got FROM public.hourly_payments WHERE task_id=t.id AND state='paid';SELECT * INTO c FROM public.hourly_claims WHERE id=p.claim_id;done:=c.state='decided' AND NOT EXISTS(SELECT FROM public.hourly_payments WHERE task_id=t.id AND state<>'paid');
UPDATE public.tasks SET price=gross,approved_price=gross,min_price=gross,max_price=gross,platform_fee=fee,paid_at=now(),payment_reference=_reference,received_payment_amount=got,received_payment_currency='USD',hourly_charge_status=CASE WHEN done THEN 'paid' ELSE 'pending' END WHERE id=t.id;
IF done AND t.status::text='submitted' THEN UPDATE public.tasks SET status='approved' WHERE id=t.id;END IF;PERFORM public.hourly_notice(t.id,'payment_confirmed',jsonb_build_object('amount',p.amount),NULL);END $$;
DO $$ DECLARE f record; BEGIN FOR f IN SELECT oid::regprocedure sig,proname FROM pg_proc WHERE pronamespace='public'::regnamespace AND proname IN('hourly_notice','hourly_ensure','hourly_cutoff','hourly_seconds','hourly_budget','hourly_sync','sync_hourly_work','hourly_timer','hourly_restriction','hourly_acceptance_guard','admin_hourly_incident','hourly_change','hourly_decide_change','hourly_submit','hourly_make_payment','hourly_review','admin_hourly_award','hourly_end','hourly_reopen','hourly_response','hourly_view','hourly_items','hourly_carried_access','begin_hourly_payment','fail_hourly_payment','settle_hourly_payment') LOOP EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC,anon,authenticated',f.sig);EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role',f.sig);IF f.proname IN('sync_hourly_work','hourly_timer','admin_hourly_incident','hourly_change','hourly_decide_change','hourly_submit','hourly_review','admin_hourly_award','hourly_end','hourly_reopen','hourly_response','hourly_view','hourly_items','hourly_carried_access') THEN EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO authenticated',f.sig);END IF;END LOOP;END $$;
NOTIFY pgrst,'reload schema';
-- Legacy approved/submitted records keep their existing payment flow; newly submitted work always creates a claim.
-- A revision cannot silently abandon a claim: request scope changes through the hours panel instead.
CREATE OR REPLACE FUNCTION public.post_hourly_task(_title text, _description text, _category text, _rate numeric, _max_hours numeric, _deadline timestamp with time zone, _tags text[] DEFAULT '{}'::text[], _urgent boolean DEFAULT false)
 RETURNS tasks
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE uid uuid := (select auth.uid()); t public.tasks; cap numeric;
BEGIN
 IF uid IS NULL OR NOT EXISTS(SELECT 1 FROM public.user_roles WHERE user_id=uid AND role='client') THEN RAISE EXCEPTION 'Clients only'; END IF;
 IF EXISTS(SELECT 1 FROM public.profiles WHERE user_id=uid AND access_revoked) THEN RAISE EXCEPTION 'This account''s access has been revoked. Contact support.'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.profiles WHERE user_id=uid AND payment_method_on_file) THEN RAISE EXCEPTION 'Authorize a payment method before posting an hourly task'; END IF;
 IF length(btrim(coalesce(_title,''))) NOT BETWEEN 1 AND 140 OR length(btrim(coalesce(_description,''))) NOT BETWEEN 1 AND 5000 OR length(btrim(coalesce(_category,''))) NOT BETWEEN 1 AND 60 THEN RAISE EXCEPTION 'Complete all task details'; END IF;
 IF _rate IS NULL OR _rate::text IN ('NaN','Infinity','-Infinity') OR _rate < 4 OR _rate <> round(_rate,2) THEN RAISE EXCEPTION 'Enter an hourly rate of at least $4 with no more than two decimals'; END IF;
 IF _max_hours IS NULL OR _max_hours::text IN ('NaN','Infinity','-Infinity') OR _max_hours < 0.25 OR _max_hours <> round(_max_hours,2) THEN RAISE EXCEPTION 'Enter the maximum hours (at least 0.25)'; END IF;
 cap := round(_rate*_max_hours,2);
 
 IF _deadline IS NULL OR _deadline::text IN ('infinity','-infinity') OR _deadline <= now() THEN RAISE EXCEPTION 'Choose a future deadline'; END IF;
 IF cardinality(coalesce(_tags,'{}'))>20 OR EXISTS(SELECT 1 FROM unnest(coalesce(_tags,'{}')) tag WHERE tag IS NULL OR length(btrim(tag)) NOT BETWEEN 1 AND 60) THEN RAISE EXCEPTION 'Use at most 20 tags, each 1 to 60 characters'; END IF;
 -- price holds the highest possible amount until the client approves the hours.
 INSERT INTO public.tasks(client_id,title,description,category,min_price,max_price,price,approved_price,platform_fee,protection_fee,status,deadline,tags,urgent,pricing_type,hourly_rate,max_hours)
 VALUES(uid,btrim(_title),btrim(_description),btrim(_category),cap,cap,cap,cap,public.task_marketplace_fee(cap),0,'open',_deadline,coalesce(_tags,'{}'),
        true,'hourly',_rate,_max_hours)
 RETURNING * INTO t;
 RETURN t;
END $function$;
CREATE OR REPLACE FUNCTION public.release_expired_locks()
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE n integer;
BEGIN
  UPDATE public.tasks t
  SET status = 'open'::public.task_status, locked_by = NULL, locked_at = NULL, lock_expires_at = NULL
  WHERE t.status = 'locked'::public.task_status AND t.pricing_type <> 'hourly'
    AND t.lock_expires_at IS NOT NULL AND t.lock_expires_at < now()
    AND NOT EXISTS (SELECT 1 FROM public.submissions s WHERE s.task_id = t.id);
  GET DIAGNOSTICS n = ROW_COUNT;
  RETURN n;
END; $function$;
CREATE OR REPLACE FUNCTION public.credit_approved_task_wallet()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE worker_fee numeric; client_fee numeric; net numeric;
BEGIN
 IF NEW.status <> 'approved'::public.task_status OR OLD.status = 'approved'::public.task_status THEN RETURN NEW; END IF;
 IF OLD.status <> 'submitted'::public.task_status OR NEW.locked_by IS NULL THEN RAISE EXCEPTION 'Only submitted work assigned to a worker can be approved'; END IF;
 IF NEW.pricing_type='hourly' AND EXISTS(SELECT FROM public.hourly_payments WHERE task_id=NEW.id) THEN RETURN NEW; END IF;
 worker_fee := public.task_marketplace_fee(NEW.price);
 client_fee := public.task_marketplace_fee(NEW.price);
 IF worker_fee > NEW.price THEN RAISE EXCEPTION 'The minimum worker fee is $1; task price must cover this fee'; END IF;
 net := NEW.price-worker_fee;
 IF NOT EXISTS(SELECT 1 FROM public.user_roles WHERE user_id=NEW.locked_by AND role='worker') THEN RAISE EXCEPTION 'The assigned account must be a worker'; END IF;
 UPDATE public.profiles SET wallet_balance=wallet_balance+net WHERE user_id=NEW.locked_by;
 IF NOT FOUND THEN RAISE EXCEPTION 'Worker profile not found'; END IF;
 INSERT INTO public.earnings_ledger(worker_id,task_id,amount,type,gross_amount,commission_amount,client_fee_amount,client_total_amount) VALUES(NEW.locked_by,NEW.id,net,'credit',NEW.price,worker_fee,client_fee,NEW.price+client_fee);
 RETURN NEW;
END; $function$;
CREATE OR REPLACE FUNCTION public.clean_task_configuration(_config jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 IMMUTABLE
 SET search_path TO ''
AS $function$
DECLARE c jsonb; price numeric; rate numeric; hours numeric; BEGIN
IF jsonb_typeof(_config) IS DISTINCT FROM 'object' THEN RAISE EXCEPTION 'Task configuration required'; END IF;
c := jsonb_build_object('title',btrim(_config->>'title'),'description',btrim(_config->>'description'),'category',_config->>'category','pricing_type',coalesce(_config->>'pricing_type','fixed'),'fixed_price',coalesce(_config->>'fixed_price',''),'hourly_rate',coalesce(_config->>'hourly_rate',''),'max_hours',coalesce(_config->>'max_hours',''),'deadline',coalesce(_config->>'deadline',''),'tags',coalesce(_config->'tags','[]'::jsonb),'urgent',coalesce((_config->>'urgent')::boolean,false));
IF length(coalesce(c->>'title','')) NOT BETWEEN 1 AND 140 OR length(coalesce(c->>'description','')) NOT BETWEEN 1 AND 5000 THEN RAISE EXCEPTION 'Enter a task title and description'; END IF;
IF c->>'category' NOT IN ('Data Entry','Social Media','Video Editing','Research','Design','Customer Support','Content','Web Development / Software','Other') OR c->>'category' IS NULL THEN RAISE EXCEPTION 'Choose a category'; END IF;
IF jsonb_typeof(c->'tags')<>'array' OR jsonb_array_length(c->'tags')>20 THEN RAISE EXCEPTION 'Use at most 20 skill tags'; END IF;
IF EXISTS(SELECT 1 FROM jsonb_array_elements(c->'tags') tag WHERE jsonb_typeof(tag)<>'string' OR length(btrim(tag #>> '{}')) NOT BETWEEN 1 AND 60) THEN RAISE EXCEPTION 'Invalid skill tag'; END IF;
IF c->>'pricing_type'='hourly' THEN
IF coalesce(c->>'hourly_rate','') !~ '^\d+(\.\d{1,2})?$' OR coalesce(c->>'max_hours','') !~ '^\d+(\.\d{1,2})?$' THEN RAISE EXCEPTION 'Enter hourly rate and maximum hours'; END IF;
rate := (c->>'hourly_rate')::numeric; hours := (c->>'max_hours')::numeric;
IF rate<4 OR hours<0.25 THEN RAISE EXCEPTION 'Hourly rate must be at least $4, maximum hours at least 0.25'; END IF;
c := c || jsonb_build_object('fixed_price','','urgent',true);
ELSIF c->>'pricing_type'='fixed' THEN
IF coalesce(c->>'fixed_price','') !~ '^\d+(\.\d{1,2})?$' THEN RAISE EXCEPTION 'Enter a fixed price'; END IF;
price := (c->>'fixed_price')::numeric; IF price<5 THEN RAISE EXCEPTION 'Fixed price must be at least $5'; END IF;
c := c || jsonb_build_object('hourly_rate','','max_hours','');
ELSE RAISE EXCEPTION 'Choose fixed or hourly pricing'; END IF;
RETURN c; END $function$;
CREATE OR REPLACE FUNCTION public.post_client_hourly_draft(_draft_id uuid, _configuration jsonb, _worker_id uuid DEFAULT NULL::uuid)
 RETURNS tasks
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE u uuid:=public.require_client_tools(); d public.client_task_drafts; t public.tasks; c jsonb:=public.clean_task_configuration(_configuration); BEGIN
SELECT * INTO d FROM public.client_task_drafts WHERE id=_draft_id AND client_id=u FOR UPDATE; IF NOT FOUND THEN RAISE EXCEPTION 'Draft not found'; END IF;
IF d.task_id IS NOT NULL THEN SELECT * INTO t FROM public.tasks WHERE id=d.task_id; RETURN t; END IF; IF d.status<>'draft' THEN RAISE EXCEPTION 'Draft already in review'; END IF;
IF d.schedule_id IS NOT NULL AND EXISTS(SELECT 1 FROM public.recurring_task_schedules s WHERE s.id=d.schedule_id AND s.status IN ('paused','cancelled')) THEN RAISE EXCEPTION 'Resume the schedule before publishing a posting.'; END IF;
 IF c->>'pricing_type'<>'hourly' THEN RAISE EXCEPTION 'Hourly draft required'; END IF;
t:=public.post_hourly_task(c->>'title',c->>'description',c->>'category',(c->>'hourly_rate')::numeric,(c->>'max_hours')::numeric,nullif(c->>'deadline','')::timestamptz,ARRAY(SELECT jsonb_array_elements_text(c->'tags')),true);
IF _worker_id IS NOT NULL THEN PERFORM public.set_task_preferred_worker(NULL,t.id,_worker_id); END IF;
UPDATE public.client_task_drafts SET configuration=c,task_id=t.id,status='published',read_at=now() WHERE id=d.id; RETURN t; END $function$;
CREATE OR REPLACE FUNCTION public.admin_resolve_dispute(_task_id uuid, _action text, _worker_amount numeric DEFAULT NULL::numeric, _client_amount numeric DEFAULT NULL::numeric, _note text DEFAULT NULL::text)
 RETURNS dispute_resolutions
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE t public.tasks; w numeric; c numeric; result public.dispute_resolutions;
BEGIN
 IF (select auth.uid()) IS NULL OR NOT (select public.is_admin()) THEN RAISE EXCEPTION 'Admins only'; END IF;
 SELECT * INTO t FROM public.tasks WHERE id = _task_id FOR UPDATE;
 IF NOT FOUND OR t.status <> 'disputed'::public.task_status THEN RAISE EXCEPTION 'This task is not an unresolved dispute'; END IF;
 IF t.pricing_type='hourly' AND EXISTS(SELECT FROM public.hourly_claims WHERE task_id=t.id) THEN RAISE EXCEPTION 'Use Hourly cases to decide the award without losing the shared budget';END IF;
 IF _action = 'release' THEN w := t.price; c := 0;
 ELSIF _action = 'refund' THEN w := 0; c := t.price;
 ELSIF _action = 'split' THEN w := _worker_amount; c := _client_amount;
 ELSE RAISE EXCEPTION 'Choose release, refund or split'; END IF;
 IF w IS NULL OR c IS NULL OR w::text IN ('NaN','Infinity','-Infinity') OR c::text IN ('NaN','Infinity','-Infinity') OR w < 0 OR c < 0 OR w <> round(w,2) OR c <> round(c,2) OR w+c <> t.price THEN RAISE EXCEPTION 'Amounts must be nonnegative cents and total the task price'; END IF;
 IF length(COALESCE(_note,'')) > 2000 THEN RAISE EXCEPTION 'Note is too long'; END IF;
 INSERT INTO public.dispute_resolutions(task_id,action,worker_amount,client_amount,admin_id,admin_email,admin_name,note) VALUES(t.id,_action,w,c,(select auth.uid()),(select auth.jwt())->>'email',COALESCE((SELECT name FROM public.profiles WHERE user_id=(select auth.uid())),'Admin'),NULLIF(btrim(_note),'')) RETURNING * INTO result;
 UPDATE public.tasks SET status='resolved'::public.task_status, flagged_for_admin=false WHERE id=t.id;
 RETURN result;
END; $function$;
CREATE OR REPLACE FUNCTION public.review_submission(_task_id uuid, _action text, _comment text DEFAULT NULL::text)
 RETURNS tasks
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE uid uuid := (SELECT auth.uid()); c text := NULLIF(BTRIM(COALESCE(_comment,'')),''); t public.tasks; result public.tasks; back boolean := _action IN ('revision','reject');
BEGIN
 IF _action NOT IN ('approve','revision','reject','dispute') THEN RAISE EXCEPTION 'Unknown action'; END IF;
 IF _action='revision' AND c IS NULL THEN RAISE EXCEPTION 'Explain what needs to change'; END IF;
 IF _action='reject' AND c IS NULL THEN RAISE EXCEPTION 'Give the reason for rejecting this work'; END IF;
 IF c IS NOT NULL AND length(c) > 2000 THEN RAISE EXCEPTION 'Comment is too long'; END IF;
 SELECT * INTO t FROM public.tasks WHERE id=_task_id AND client_id=uid FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'This task is not awaiting your review'; END IF;
 IF t.pricing_type='hourly' AND EXISTS(SELECT FROM public.hourly_claims WHERE task_id=t.id) THEN RAISE EXCEPTION 'Use Hours and payment to review this hourly claim'; END IF;
 IF _action='dispute' AND t.status='approved' THEN
   IF t.auto_approved_at IS NOT NULL THEN RAISE EXCEPTION 'This work was approved automatically after 24 hours without a review, so it can no longer be disputed'; END IF;
   IF t.delivered_final_at IS NOT NULL THEN RAISE EXCEPTION 'Dispute rights were forfeited when this task was marked as used/delivered final'; END IF;
   IF t.dispute_deadline IS NULL OR now() >= t.dispute_deadline THEN RAISE EXCEPTION 'The dispute window for this task has closed'; END IF;
   IF EXISTS (SELECT 1 FROM public.dispute_resolutions r WHERE r.task_id=t.id) THEN RAISE EXCEPTION 'This task already has a dispute decision'; END IF;
 ELSIF t.status <> 'submitted' THEN RAISE EXCEPTION 'This task is not awaiting your review';
 END IF;
 UPDATE public.tasks SET
  status = CASE WHEN _action='approve' THEN 'approved'::public.task_status WHEN _action='dispute' THEN 'disputed'::public.task_status ELSE 'locked'::public.task_status END,
  revision_note = CASE WHEN back THEN c ELSE NULL END,
  rejected_at = CASE WHEN _action='reject' THEN now() ELSE NULL END,
  lock_expires_at = CASE WHEN back THEN now() + CASE WHEN price < 20 THEN interval '2 hours' ELSE interval '24 hours' END ELSE lock_expires_at END,
  flagged_for_admin = (_action='dispute'),
  dispute_reason = CASE WHEN _action='dispute' THEN c ELSE NULL END,
  dispute_deadline = CASE WHEN _action='approve' THEN now() + public.dispute_window() ELSE dispute_deadline END,
  support_alerted_at = CASE WHEN _action='dispute' THEN now() ELSE support_alerted_at END,
  worker_revision_proposal = NULL, worker_revision_proposed_at = NULL
 WHERE id=t.id RETURNING * INTO result;
 RETURN result;
END; $function$;
CREATE OR REPLACE FUNCTION public.client_spending_records()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$ DECLARE u uuid:=public.require_client_tools(); BEGIN
RETURN coalesce((SELECT jsonb_agg(r ORDER BY r.at) FROM (
SELECT 'payment:'||t.id::text AS id,t.id AS task_id,t.title,t.category,t.pricing_type,t.received_payment_currency AS currency,t.paid_at AS at,t.received_payment_amount AS amount,t.status::text AS task_status,t.payment_reference AS reference FROM public.tasks t WHERE t.client_id=u AND t.paid_at IS NOT NULL AND t.received_payment_amount IS NOT NULL AND (t.pricing_type='fixed' OR (t.hourly_charge_status='paid' AND NOT EXISTS(SELECT FROM public.hourly_payments hp WHERE hp.task_id=t.id)))
UNION ALL SELECT 'hourly:'||hp.id,t.id,t.title,t.category,t.pricing_type,'USD',hp.paid_at,hp.received,t.status::text,hp.reference FROM public.hourly_payments hp JOIN public.tasks t ON t.id=hp.task_id WHERE t.client_id=u AND hp.state='paid'
UNION ALL SELECT 'extra:'||p.charge_id::text,p.task_id,t.title||' · Extra work',t.category,t.pricing_type,'USD',p.paid_at,p.total_amount,t.status::text,p.payment_reference FROM public.task_extra_charge_payments p JOIN public.tasks t ON t.id=p.task_id WHERE p.client_id=u AND p.paid_at IS NOT NULL
UNION ALL SELECT 'refund:'||f.id::text,t.id,t.title,t.category,t.pricing_type,upper(f.currency),f.completed_at,-f.amount,t.status::text,f.provider_reference FROM public.task_refunds f JOIN public.tasks t ON t.id=f.task_id WHERE f.client_id=u AND t.client_id=u AND f.status='completed' AND f.completed_at IS NOT NULL AND t.received_payment_amount IS NOT NULL AND 'whop:'||f.payment_id=t.payment_reference AND upper(f.currency)=t.received_payment_currency
) r),'[]'); END $function$;
CREATE OR REPLACE FUNCTION public.submit_task_work(_task_id uuid, _deliverable_text text, _deliverable_url text, _deliverable_file_path text DEFAULT NULL::text)
 RETURNS submissions
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  current_user_id uuid := (SELECT auth.uid());
  new_submission public.submissions; t public.tasks;
  clean_text text := NULLIF(BTRIM(COALESCE(_deliverable_text, '')), '');
  clean_url text := NULLIF(BTRIM(COALESCE(_deliverable_url, '')), '');
  clean_file text := NULLIF(BTRIM(COALESCE(_deliverable_file_path, '')), '');
BEGIN
  IF EXISTS(SELECT FROM public.tasks WHERE id=_task_id AND pricing_type='hourly') THEN PERFORM public.hourly_submit(_task_id,(SELECT hours_worked FROM public.tasks WHERE id=_task_id),coalesce(clean_text,'Work submitted'),clean_text,clean_url,clean_file,clean_text);SELECT * INTO new_submission FROM public.submissions WHERE task_id=_task_id ORDER BY submitted_at DESC LIMIT 1;RETURN new_submission;END IF;
  IF clean_url IS NULL AND clean_file IS NULL THEN RAISE EXCEPTION 'Add a link to your work or upload a file'; END IF;
  IF clean_url IS NOT NULL AND (NOT public.is_secure_link(clean_url) OR length(clean_url) > 500) THEN RAISE EXCEPTION 'Links must start with https://'; END IF;
  IF clean_file IS NOT NULL AND split_part(clean_file, '/', 1) <> _task_id::text THEN RAISE EXCEPTION 'Invalid file'; END IF;
  IF EXISTS (SELECT 1 FROM public.project_blueprints b JOIN public.blueprint_milestones m ON m.blueprint_id = b.id
             WHERE b.task_id = _task_id AND b.status = 'agreed' AND m.status = 'pending') THEN
    RAISE EXCEPTION 'Tick each phase in the Progress tab first. The final phase sends the whole project for review.';
  END IF;
  UPDATE public.tasks SET status = 'submitted'::public.task_status, revision_note = NULL
  WHERE id = _task_id AND status = 'locked'::public.task_status
    AND locked_by = current_user_id AND (lock_expires_at IS NULL OR lock_expires_at >= now())
  RETURNING * INTO t;
  IF NOT FOUND THEN RAISE EXCEPTION 'This task is not locked to you or the lock has expired'; END IF;
  INSERT INTO public.submissions (task_id, worker_id, deliverable_text, deliverable_url, deliverable_file_path)
  VALUES (_task_id, current_user_id, clean_text, clean_url, clean_file) RETURNING * INTO new_submission;
  INSERT INTO public.worker_notifications(worker_id,task_id,kind,title,body)
  VALUES (t.client_id, t.id, 'work_submitted', t.title, 'The worker submitted their work. Review the link, files and notes on your dashboard.')
  ON CONFLICT(worker_id,task_id,kind) DO UPDATE SET read_at=NULL, created_at=now(), body=EXCLUDED.body;
  RETURN new_submission;
END; $function$;
CREATE OR REPLACE FUNCTION public.task_post_expires_at(_pricing_type text,_urgent boolean,_deadline timestamptz,_created_at timestamptz) RETURNS timestamptz LANGUAGE sql IMMUTABLE SET search_path='' AS $$ SELECT CASE WHEN _pricing_type='hourly' THEN least(_created_at+public.fast_task_window(),_deadline) WHEN public.task_is_urgent(_urgent,_deadline,_created_at) THEN _deadline END $$;-- Legacy approval continues on the old collection path; claims created by the new submission flow use per-claim payments.
CREATE OR REPLACE FUNCTION public.approve_hourly_hours(_task_id uuid) RETURNS public.tasks LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$ DECLARE t public.tasks;c uuid;amt numeric;BEGIN SELECT * INTO t FROM public.tasks WHERE id=_task_id AND client_id=auth.uid() FOR UPDATE;IF NOT FOUND OR t.pricing_type<>'hourly' THEN RAISE EXCEPTION 'This task is not awaiting your review';END IF;IF t.hours_approved_at IS NOT NULL THEN RETURN t;END IF;SELECT id INTO c FROM public.hourly_claims WHERE task_id=t.id;IF c IS NOT NULL THEN PERFORM public.hourly_review(c,'approve'); ELSE IF t.status::text<>'submitted' OR t.hours_worked IS NULL THEN RAISE EXCEPTION 'Not awaiting review';END IF;amt:=round(t.hourly_rate*t.hours_worked,2);UPDATE public.tasks SET price=amt,approved_price=amt,min_price=amt,max_price=amt,platform_fee=public.task_marketplace_fee(amt),hours_approved_at=now(),hourly_charge_status='pending' WHERE id=t.id;END IF;SELECT * INTO t FROM public.tasks WHERE id=t.id;RETURN t;END $$;
-- New disputes on hourly work protect the recorded time; old completed/paid disputes are left unchanged.
CREATE FUNCTION public.hourly_dispute_sync() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$ DECLARE a public.hourly_assignments;sec integer;amt numeric;BEGIN IF NEW.pricing_type='hourly' AND NEW.status::text='disputed' AND OLD.status::text IN ('locked','submitted') THEN PERFORM public.hourly_ensure(NEW.id);SELECT * INTO a FROM public.hourly_assignments WHERE task_id=NEW.id;sec:=public.hourly_seconds(NEW.id);amt:=round(NEW.hourly_rate*round(sec/3600.0,2),2);INSERT INTO public.hourly_claims(task_id,state,tracked_seconds,amount,reserve,case_at,case_reason,decision_note) VALUES(NEW.id,'admin',sec,amt,amt,now(),'dispute',NEW.dispute_reason) ON CONFLICT(task_id) DO UPDATE SET state='admin',case_at=coalesce(hourly_claims.case_at,now()),case_reason='dispute' WHERE hourly_claims.state<>'decided';END IF;RETURN NEW;END $$;
CREATE TRIGGER hourly_dispute_sync AFTER UPDATE ON public.tasks FOR EACH ROW EXECUTE FUNCTION public.hourly_dispute_sync();
REVOKE ALL ON FUNCTION public.hourly_dispute_sync() FROM PUBLIC,anon,authenticated;
