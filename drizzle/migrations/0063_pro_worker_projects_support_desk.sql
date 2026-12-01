-- Pro for workers: $400+ scheduled projects are Pro-only
CREATE OR REPLACE FUNCTION public.scheduling_task_board()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE uid uuid := (select auth.uid());
BEGIN
 IF uid IS NULL OR NOT EXISTS(SELECT 1 FROM public.user_roles WHERE user_id=uid AND role='worker') THEN RAISE EXCEPTION 'Workers only'; END IF;
 IF public.current_plan()<>'pro' THEN RETURN '[]'::jsonb; END IF;
 RETURN coalesce((SELECT jsonb_agg(jsonb_build_object('id',t.id,'title',t.title,'description',t.description,'category',t.category,'tags',t.tags,'min_price',t.min_price,'max_price',t.max_price,'deadline',t.deadline,'created_at',t.created_at,
   'slots',(SELECT coalesce(jsonb_agg(jsonb_build_object('id',s.id,'starts_at',s.starts_at,'timezone',s.timezone) ORDER BY s.starts_at),'[]'::jsonb) FROM public.task_time_slots s WHERE s.task_id=t.id AND s.starts_at>now())) ORDER BY t.created_at DESC)
  FROM public.tasks t WHERE t.status='scheduling_open' AND t.client_id<>uid AND (t.deadline IS NULL OR t.deadline>now())
   AND NOT EXISTS(SELECT 1 FROM public.scheduled_calls c WHERE c.task_id=t.id AND c.status IN ('booked','completed'))
   AND EXISTS(SELECT 1 FROM public.task_time_slots s WHERE s.task_id=t.id AND s.starts_at>now())),'[]'::jsonb);
END $function$;

CREATE OR REPLACE FUNCTION public.scheduled_project_count()
 RETURNS integer
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE uid uuid := (select auth.uid());
BEGIN
 IF uid IS NULL OR NOT EXISTS(SELECT 1 FROM public.user_roles WHERE user_id=uid AND role='worker') THEN RAISE EXCEPTION 'Workers only'; END IF;
 RETURN (SELECT count(*)::integer FROM public.tasks t WHERE t.status='scheduling_open' AND t.client_id<>uid AND (t.deadline IS NULL OR t.deadline>now())
   AND NOT EXISTS(SELECT 1 FROM public.scheduled_calls c WHERE c.task_id=t.id AND c.status IN ('booked','completed'))
   AND EXISTS(SELECT 1 FROM public.task_time_slots s WHERE s.task_id=t.id AND s.starts_at>now()));
END $function$;
REVOKE ALL ON FUNCTION public.scheduled_project_count() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.scheduled_project_count() TO authenticated;

CREATE OR REPLACE FUNCTION public.book_task_call(_slot_id uuid)
 RETURNS public.scheduled_calls
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE uid uuid := (select auth.uid()); s public.task_time_slots; t public.tasks; c public.scheduled_calls;
BEGIN
 IF uid IS NULL OR NOT EXISTS(SELECT 1 FROM public.user_roles WHERE user_id=uid AND role='worker') THEN RAISE EXCEPTION 'Workers only'; END IF;
 IF public.current_plan()<>'pro' THEN RAISE EXCEPTION 'Projects of $400 or more are for Pro workers. Upgrade to Pro to book this call.'; END IF;
 IF NOT public.worker_payout_verified(uid) THEN RAISE EXCEPTION 'Complete automated payout verification to start taking tasks.'; END IF;
 SELECT * INTO s FROM public.task_time_slots WHERE id=_slot_id;
 IF NOT FOUND THEN RAISE EXCEPTION 'Time slot not found'; END IF;
 SELECT * INTO t FROM public.tasks WHERE id=s.task_id FOR UPDATE;
 IF t.status<>'scheduling_open' OR t.client_id=uid THEN RAISE EXCEPTION 'This task is not open for booking'; END IF;
 IF s.starts_at<=now() THEN RAISE EXCEPTION 'This time slot has passed'; END IF;
 IF EXISTS(SELECT 1 FROM public.scheduled_calls WHERE task_id=t.id AND status IN ('booked','completed')) THEN RAISE EXCEPTION 'Another worker already booked a call for this task'; END IF;
 INSERT INTO public.scheduled_calls(task_id,client_id,worker_id,slot_id,scheduled_at,timezone) VALUES(t.id,t.client_id,uid,s.id,s.starts_at,s.timezone) RETURNING * INTO c;
 INSERT INTO public.worker_notifications(worker_id,task_id,kind,title,body) VALUES
  (uid,t.id,'call_booked',t.title,'Your call is booked. After the call, agree on the final budget on the task.'),
  (t.client_id,t.id,'call_booked',t.title,'A worker booked a call for this task. After the call, agree on the final budget.')
 ON CONFLICT(worker_id,task_id,kind) DO NOTHING;
 RETURN c;
END $function$;

-- Support desk
CREATE TABLE public.support_tickets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ticket_code text NOT NULL UNIQUE DEFAULT ('SUP-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8))),
  user_id uuid NOT NULL REFERENCES public.profiles(user_id),
  subject text NOT NULL CHECK (char_length(btrim(subject)) BETWEEN 3 AND 140),
  category text NOT NULL CHECK (category IN ('account','payments','task','technical','other')),
  description text NOT NULL CHECK (char_length(btrim(description)) BETWEEN 10 AND 5000),
  attachment_path text,
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open','in_progress','resolved')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX support_tickets_user_id_idx ON public.support_tickets (user_id, created_at DESC);
CREATE INDEX support_tickets_status_idx ON public.support_tickets (status, created_at DESC);
GRANT SELECT, INSERT ON public.support_tickets TO authenticated;
GRANT ALL ON public.support_tickets TO service_role;
ALTER TABLE public.support_tickets ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Members read own tickets, staff read all" ON public.support_tickets FOR SELECT TO authenticated
  USING (user_id = (select auth.uid()) OR (select public.is_admin()));
CREATE POLICY "Members open their own tickets" ON public.support_tickets FOR INSERT TO authenticated
  WITH CHECK (user_id = (select auth.uid()) AND status = 'open'
    AND (attachment_path IS NULL OR attachment_path LIKE ((select auth.uid())::text || '/%')));

CREATE TABLE public.support_ticket_replies (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ticket_id uuid NOT NULL REFERENCES public.support_tickets(id),
  author_id uuid NOT NULL,
  author_name text NOT NULL,
  body text NOT NULL CHECK (char_length(btrim(body)) BETWEEN 1 AND 5000),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX support_ticket_replies_ticket_id_idx ON public.support_ticket_replies (ticket_id, created_at);
GRANT SELECT ON public.support_ticket_replies TO authenticated;
GRANT ALL ON public.support_ticket_replies TO service_role;
ALTER TABLE public.support_ticket_replies ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Ticket owners and staff read replies" ON public.support_ticket_replies FOR SELECT TO authenticated
  USING (ticket_id IN (SELECT id FROM public.support_tickets WHERE user_id = (select auth.uid())) OR (select public.is_admin()));

CREATE TRIGGER admin_change_log AFTER UPDATE ON public.support_tickets FOR EACH ROW EXECUTE FUNCTION public.log_admin_change();

CREATE FUNCTION public.admin_support_tickets(_status text DEFAULT NULL)
 RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO '' AS $function$
BEGIN
 IF NOT public.is_admin() THEN RAISE EXCEPTION 'Admins only'; END IF;
 RETURN coalesce((SELECT jsonb_agg(x ORDER BY x.created_at DESC) FROM (
   SELECT t.id, t.ticket_code, t.subject, t.category, t.description, t.attachment_path, t.status, t.created_at, t.updated_at,
     p.name AS user_name, p.email AS user_email,
     (SELECT coalesce(jsonb_agg(jsonb_build_object('id',r.id,'author_name',r.author_name,'body',r.body,'created_at',r.created_at) ORDER BY r.created_at),'[]'::jsonb)
        FROM public.support_ticket_replies r WHERE r.ticket_id=t.id) AS replies
   FROM public.support_tickets t LEFT JOIN public.profiles p ON p.user_id=t.user_id
   WHERE _status IS NULL OR t.status=_status
   ORDER BY t.created_at DESC LIMIT 200) x), '[]'::jsonb);
END $function$;

CREATE FUNCTION public.admin_update_support_ticket(_ticket_id uuid, _status text, _reply text DEFAULT NULL)
 RETURNS public.support_tickets LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $function$
DECLARE uid uuid := (select auth.uid()); t public.support_tickets; msg text := nullif(btrim(coalesce(_reply,'')),'');
BEGIN
 IF NOT public.is_admin() THEN RAISE EXCEPTION 'Admins only'; END IF;
 IF _status NOT IN ('open','in_progress','resolved') THEN RAISE EXCEPTION 'Invalid status'; END IF;
 IF msg IS NOT NULL AND char_length(msg) > 5000 THEN RAISE EXCEPTION 'Keep the reply under 5,000 characters'; END IF;
 SELECT * INTO t FROM public.support_tickets WHERE id=_ticket_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Ticket not found'; END IF;
 IF msg IS NOT NULL THEN
   INSERT INTO public.support_ticket_replies(ticket_id,author_id,author_name,body)
   VALUES(t.id,uid,coalesce((SELECT name FROM public.profiles WHERE user_id=uid),'Support'),msg);
 END IF;
 UPDATE public.support_tickets SET status=_status, updated_at=now() WHERE id=t.id RETURNING * INTO t;
 RETURN t;
END $function$;
REVOKE ALL ON FUNCTION public.admin_support_tickets(text), public.admin_update_support_ticket(uuid,text,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_support_tickets(text), public.admin_update_support_ticket(uuid,text,text) TO authenticated;

CREATE POLICY "Members upload their own support attachments" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'support-attachments' AND (storage.foldername(name))[1] = ((select auth.uid()))::text);
CREATE POLICY "Owners and staff read support attachments" ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'support-attachments' AND ((storage.foldername(name))[1] = ((select auth.uid()))::text OR (select public.is_admin())));