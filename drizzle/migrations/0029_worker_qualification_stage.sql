ALTER TABLE public.profiles ADD COLUMN worker_stage text NOT NULL DEFAULT 'pending_qualification' CHECK (worker_stage IN ('pending_qualification','qualified'));
UPDATE public.profiles SET worker_stage='qualified';

CREATE TABLE public.qualification_tasks(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 kind text NOT NULL DEFAULT 'sample_task' CHECK (kind IN ('sample_task')),
 title text NOT NULL CHECK (char_length(title) BETWEEN 3 AND 160),
 instructions text NOT NULL CHECK (char_length(instructions) BETWEEN 10 AND 4000),
 position integer NOT NULL DEFAULT 0,
 active boolean NOT NULL DEFAULT true,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now());
GRANT SELECT ON public.qualification_tasks TO authenticated;
GRANT ALL ON public.qualification_tasks TO service_role;
ALTER TABLE public.qualification_tasks ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Signed-in users read active qualification tasks" ON public.qualification_tasks FOR SELECT TO authenticated USING (active OR (select public.is_admin()));
INSERT INTO public.qualification_tasks(title,instructions,position) VALUES
('Clean up a contact list','Here are 5 messy rows: "jOHN smith, JOHN@MAIL.COM ,555 0101", "ana  lee,ana@site.io,", "Raj Patel , raj@x.com, 555-0199", "  mei chen,MEI@CHEN.ORG,5550123", "Tom O''Neil,tom@site.io,555 0144". Return them as clean rows: Title-case name, lowercase email, phone formatted as 555-0101 (blank if missing).',1),
('Reply to a customer','A customer writes: "I paid yesterday but still can''t log in and nobody answers. This is ridiculous." Write a short, friendly reply that apologises, explains the next step and sets a clear expectation.',2),
('Summarise a short brief','In 3 bullet points, summarise what a client wants from this brief: "We need 20 product descriptions for our online shop, about 80 words each, friendly tone, delivered as a spreadsheet by Friday. Include one keyword per product."',3);

CREATE TABLE public.qualification_submissions(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 worker_id uuid NOT NULL REFERENCES public.profiles(user_id),
 qualification_task_id uuid NOT NULL REFERENCES public.qualification_tasks(id),
 response_text text NOT NULL CHECK (char_length(response_text) BETWEEN 1 AND 8000),
 response_url text CHECK (response_url IS NULL OR response_url ~ '^https?://'),
 submitted_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(worker_id, qualification_task_id));
CREATE INDEX qualification_submissions_task_idx ON public.qualification_submissions(qualification_task_id);
GRANT SELECT ON public.qualification_submissions TO authenticated;
GRANT ALL ON public.qualification_submissions TO service_role;
ALTER TABLE public.qualification_submissions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Workers read own qualification work, admins all" ON public.qualification_submissions FOR SELECT TO authenticated USING (worker_id=(select auth.uid()) OR (select public.is_admin()));

CREATE TABLE public.qualification_reviews(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 worker_id uuid NOT NULL REFERENCES public.profiles(user_id),
 decision text NOT NULL CHECK (decision IN ('qualified','needs_improvement')),
 comment text,
 admin_id uuid NOT NULL,
 admin_email text NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX qualification_reviews_worker_idx ON public.qualification_reviews(worker_id, created_at DESC);
GRANT SELECT ON public.qualification_reviews TO authenticated;
GRANT ALL ON public.qualification_reviews TO service_role;
ALTER TABLE public.qualification_reviews ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Workers read own qualification reviews, admins all" ON public.qualification_reviews FOR SELECT TO authenticated USING (worker_id=(select auth.uid()) OR (select public.is_admin()));

CREATE FUNCTION public.submit_qualification_task(_qualification_task_id uuid,_response_text text,_response_url text) RETURNS public.qualification_submissions LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE uid uuid := (select auth.uid()); s public.qualification_submissions;
BEGIN
 IF uid IS NULL OR NOT EXISTS(SELECT 1 FROM public.user_roles WHERE user_id=uid AND role='worker') THEN RAISE EXCEPTION 'Only workers can submit qualification tasks'; END IF;
 IF (SELECT worker_stage FROM public.profiles WHERE user_id=uid)='qualified' THEN RAISE EXCEPTION 'You are already qualified'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.qualification_tasks WHERE id=_qualification_task_id AND active) THEN RAISE EXCEPTION 'This qualification task is unavailable'; END IF;
 IF btrim(coalesce(_response_text,''))='' THEN RAISE EXCEPTION 'Add your answer'; END IF;
 INSERT INTO public.qualification_submissions(worker_id,qualification_task_id,response_text,response_url)
 VALUES(uid,_qualification_task_id,btrim(_response_text),nullif(btrim(coalesce(_response_url,'')),''))
 ON CONFLICT(worker_id,qualification_task_id) DO UPDATE SET response_text=EXCLUDED.response_text,response_url=EXCLUDED.response_url,submitted_at=now()
 RETURNING * INTO s;
 RETURN s;
END $$;

CREATE FUNCTION public.admin_qualification_queue() RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF NOT public.is_admin() THEN RAISE EXCEPTION 'Admin access required'; END IF;
 RETURN coalesce((SELECT jsonb_agg(w ORDER BY w->>'last_submitted_at') FROM (
  SELECT jsonb_build_object('worker_id',p.user_id,'name',p.name,'email',p.email,'worker_stage',p.worker_stage,
   'last_submitted_at',max(s.submitted_at),
   'submissions',jsonb_agg(jsonb_build_object('id',s.id,'task_title',q.title,'instructions',q.instructions,'response_text',s.response_text,'response_url',s.response_url,'submitted_at',s.submitted_at) ORDER BY q.position),
   'last_review',(SELECT jsonb_build_object('decision',r.decision,'comment',r.comment,'created_at',r.created_at,'admin_email',r.admin_email) FROM public.qualification_reviews r WHERE r.worker_id=p.user_id ORDER BY r.created_at DESC LIMIT 1)) w
  FROM public.profiles p JOIN public.qualification_submissions s ON s.worker_id=p.user_id JOIN public.qualification_tasks q ON q.id=s.qualification_task_id
  WHERE p.worker_stage='pending_qualification'
  GROUP BY p.user_id) x),'[]'::jsonb);
END $$;

CREATE FUNCTION public.admin_review_qualification(_worker_id uuid,_qualified boolean,_comment text) RETURNS public.qualification_reviews LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE r public.qualification_reviews; uid uuid := (select auth.uid());
BEGIN
 IF NOT public.is_admin() THEN RAISE EXCEPTION 'Admin access required'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.user_roles WHERE user_id=_worker_id AND role='worker') THEN RAISE EXCEPTION 'Not a worker'; END IF;
 IF NOT _qualified AND btrim(coalesce(_comment,''))='' THEN RAISE EXCEPTION 'Explain what needs improvement'; END IF;
 INSERT INTO public.qualification_reviews(worker_id,decision,comment,admin_id,admin_email)
 VALUES(_worker_id,CASE WHEN _qualified THEN 'qualified' ELSE 'needs_improvement' END,nullif(btrim(coalesce(_comment,'')),''),uid,coalesce((select auth.jwt()->>'email'),'')) RETURNING * INTO r;
 IF _qualified THEN UPDATE public.profiles SET worker_stage='qualified' WHERE user_id=_worker_id; END IF;
 RETURN r;
END $$;

CREATE FUNCTION public.admin_save_qualification_task(_id uuid,_title text,_instructions text,_position integer,_active boolean) RETURNS public.qualification_tasks LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE q public.qualification_tasks;
BEGIN
 IF NOT public.is_admin() THEN RAISE EXCEPTION 'Admin access required'; END IF;
 IF _id IS NULL THEN
  INSERT INTO public.qualification_tasks(title,instructions,position,active) VALUES(btrim(_title),btrim(_instructions),coalesce(_position,0),coalesce(_active,true)) RETURNING * INTO q;
 ELSE
  UPDATE public.qualification_tasks SET title=btrim(_title),instructions=btrim(_instructions),position=coalesce(_position,position),active=coalesce(_active,active),updated_at=now() WHERE id=_id RETURNING * INTO q;
  IF NOT FOUND THEN RAISE EXCEPTION 'Qualification task not found'; END IF;
 END IF;
 RETURN q;
END $$;

REVOKE EXECUTE ON FUNCTION public.submit_qualification_task(uuid,text,text), public.admin_qualification_queue(), public.admin_review_qualification(uuid,boolean,text), public.admin_save_qualification_task(uuid,text,text,integer,boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.submit_qualification_task(uuid,text,text), public.admin_qualification_queue(), public.admin_review_qualification(uuid,boolean,text), public.admin_save_qualification_task(uuid,text,text,integer,boolean) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.premium_worker_matches(_task_id uuid, _worker_id uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO '' AS $function$
 SELECT EXISTS(SELECT 1 FROM public.tasks t JOIN public.profiles p ON p.user_id=_worker_id JOIN public.user_roles r ON r.user_id=p.user_id AND r.role='worker' WHERE t.id=_task_id AND t.premium AND p.worker_stage='qualified' AND p.user_id<>t.client_id AND public.normalized_task_tags(t.tags||ARRAY[t.category]) && public.normalized_task_tags(p.work_categories||p.skills));
$function$;

CREATE OR REPLACE FUNCTION public.start_task_negotiation(_task_id uuid) RETURNS task_negotiations LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $function$
DECLARE t public.tasks; n public.task_negotiations; uid uuid := (select auth.uid());
BEGIN
 IF uid IS NULL OR NOT EXISTS(SELECT 1 FROM public.user_roles WHERE user_id=uid AND role='worker') THEN RAISE EXCEPTION 'Only workers can express interest'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.profiles WHERE user_id=uid AND worker_stage='qualified') THEN RAISE EXCEPTION 'Complete worker qualification before expressing interest'; END IF;
 PERFORM public.release_expired_locks();
 SELECT * INTO t FROM public.tasks WHERE id=_task_id FOR UPDATE;
 IF NOT FOUND OR t.status<>'open' OR t.active_negotiation_id IS NOT NULL THEN RAISE EXCEPTION 'This task is already in negotiation or unavailable'; END IF;
 IF t.client_id=uid THEN RAISE EXCEPTION 'You cannot negotiate your own task'; END IF;
 IF t.deadline IS NOT NULL AND t.deadline<=now() THEN RAISE EXCEPTION 'The task deadline has passed'; END IF;
 IF EXISTS(SELECT 1 FROM public.task_negotiations WHERE task_id=_task_id AND worker_id=uid AND status='declined') THEN RAISE EXCEPTION 'The client has declined your interest in this task'; END IF;
 INSERT INTO public.task_negotiations(task_id,worker_id,client_id) VALUES(t.id,uid,t.client_id) RETURNING * INTO n;
 UPDATE public.tasks SET active_negotiation_id=n.id WHERE id=t.id;
 RETURN n;
END; $function$;