-- 1. Account access revocation
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS access_revoked boolean NOT NULL DEFAULT false;

CREATE OR REPLACE FUNCTION public.admin_set_user_access(_user_id uuid, _revoked boolean)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $function$
BEGIN
  IF NOT public.is_admin() THEN RAISE EXCEPTION 'Admins only'; END IF;
  IF _revoked IS NULL THEN RAISE EXCEPTION 'Choose revoke or restore'; END IF;
  IF _user_id = (SELECT auth.uid()) THEN RAISE EXCEPTION 'You cannot change your own access'; END IF;
  IF _user_id = (SELECT user_id FROM public.platform_owner WHERE singleton) THEN RAISE EXCEPTION 'The primary owner''s access cannot be changed'; END IF;
  IF EXISTS(SELECT 1 FROM public.user_team_roles WHERE user_id=_user_id) AND NOT public.is_super_admin() THEN RAISE EXCEPTION 'Only a super-admin can change a team member''s access'; END IF;
  UPDATE public.profiles SET access_revoked=_revoked WHERE user_id=_user_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Account not found'; END IF;
END $function$;
REVOKE ALL ON FUNCTION public.admin_set_user_access(uuid, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_set_user_access(uuid, boolean) TO authenticated, service_role;

-- A revoked account cannot start anything new. TG_ARGV[0] names the column holding the acting member.
CREATE OR REPLACE FUNCTION public.block_revoked_account()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $function$
DECLARE who uuid := nullif(to_jsonb(NEW)->>TG_ARGV[0],'')::uuid;
BEGIN
  IF EXISTS(SELECT 1 FROM public.profiles p WHERE p.access_revoked AND (p.user_id=who OR p.user_id=(SELECT auth.uid()))) THEN
    RAISE EXCEPTION 'This account''s access has been revoked. Contact support.';
  END IF;
  RETURN NEW;
END $function$;
DROP TRIGGER IF EXISTS block_revoked_account ON public.tasks;
CREATE TRIGGER block_revoked_account BEFORE INSERT ON public.tasks FOR EACH ROW EXECUTE FUNCTION public.block_revoked_account('client_id');
DROP TRIGGER IF EXISTS block_revoked_account ON public.task_negotiations;
CREATE TRIGGER block_revoked_account BEFORE INSERT ON public.task_negotiations FOR EACH ROW EXECUTE FUNCTION public.block_revoked_account('worker_id');
DROP TRIGGER IF EXISTS block_revoked_account ON public.submissions;
CREATE TRIGGER block_revoked_account BEFORE INSERT ON public.submissions FOR EACH ROW EXECUTE FUNCTION public.block_revoked_account('worker_id');
DROP TRIGGER IF EXISTS block_revoked_account ON public.task_messages;
CREATE TRIGGER block_revoked_account BEFORE INSERT ON public.task_messages FOR EACH ROW EXECUTE FUNCTION public.block_revoked_account('sender_id');
DROP TRIGGER IF EXISTS block_revoked_account ON public.reports;
CREATE TRIGGER block_revoked_account BEFORE INSERT ON public.reports FOR EACH ROW EXECUTE FUNCTION public.block_revoked_account('reporter_id');
DROP TRIGGER IF EXISTS block_revoked_account ON public.payout_requests;
CREATE TRIGGER block_revoked_account BEFORE INSERT ON public.payout_requests FOR EACH ROW EXECUTE FUNCTION public.block_revoked_account('worker_id');

-- 2. Reports: optional description, opposite roles only
ALTER TABLE public.reports DROP CONSTRAINT IF EXISTS reports_description_len;
ALTER TABLE public.reports ADD CONSTRAINT reports_description_len CHECK (length(description) <= 2000);

CREATE OR REPLACE FUNCTION public.enforce_cross_role_report()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $function$
BEGIN
  -- The two sides of the same task are always client and worker, whichever role each is using right now.
  IF NEW.task_id IS NOT NULL AND EXISTS(
    SELECT 1 FROM public.tasks t WHERE t.id=NEW.task_id AND (
      (t.client_id=NEW.reporter_id AND (t.locked_by=NEW.reported_user_id OR EXISTS(SELECT 1 FROM public.task_assignments a WHERE a.task_id=t.id AND a.worker_id=NEW.reported_user_id)))
      OR (t.client_id=NEW.reported_user_id AND (t.locked_by=NEW.reporter_id OR EXISTS(SELECT 1 FROM public.task_assignments a WHERE a.task_id=t.id AND a.worker_id=NEW.reporter_id))))
  ) THEN RETURN NEW; END IF;
  IF public.active_role(NEW.reporter_id) IS NOT DISTINCT FROM public.active_role(NEW.reported_user_id) THEN
    RAISE EXCEPTION 'Clients can only report workers, and workers can only report clients';
  END IF;
  RETURN NEW;
END $function$;
DROP TRIGGER IF EXISTS enforce_cross_role_report ON public.reports;
CREATE TRIGGER enforce_cross_role_report BEFORE INSERT ON public.reports FOR EACH ROW EXECUTE FUNCTION public.enforce_cross_role_report();

-- 3. Notifications: mark all read, clear all
ALTER TABLE public.worker_notifications ADD COLUMN IF NOT EXISTS cleared_at timestamptz;
ALTER TABLE public.verification_reminders ADD COLUMN IF NOT EXISTS cleared_at timestamptz;

CREATE OR REPLACE FUNCTION public.resurface_notification()
RETURNS trigger LANGUAGE plpgsql SET search_path TO '' AS $function$
BEGIN
  IF NEW.created_at IS DISTINCT FROM OLD.created_at OR (OLD.read_at IS NOT NULL AND NEW.read_at IS NULL) THEN NEW.cleared_at := NULL; END IF;
  RETURN NEW;
END $function$;
DROP TRIGGER IF EXISTS resurface_notification ON public.worker_notifications;
CREATE TRIGGER resurface_notification BEFORE UPDATE ON public.worker_notifications FOR EACH ROW EXECUTE FUNCTION public.resurface_notification();

CREATE OR REPLACE FUNCTION public.mark_all_worker_notifications_read()
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $function$
DECLARE uid uuid := (SELECT auth.uid());
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Sign in first'; END IF;
  UPDATE public.worker_notifications SET read_at=now() WHERE worker_id=uid AND read_at IS NULL;
  UPDATE public.verification_reminders SET read_at=now() WHERE user_id=uid AND read_at IS NULL;
END $function$;
CREATE OR REPLACE FUNCTION public.clear_all_worker_notifications()
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $function$
DECLARE uid uuid := (SELECT auth.uid());
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Sign in first'; END IF;
  UPDATE public.worker_notifications SET cleared_at=now(), read_at=coalesce(read_at,now()) WHERE worker_id=uid AND cleared_at IS NULL;
  UPDATE public.verification_reminders SET cleared_at=now(), read_at=coalesce(read_at,now()) WHERE user_id=uid AND cleared_at IS NULL;
END $function$;
REVOKE ALL ON FUNCTION public.mark_all_worker_notifications_read() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.clear_all_worker_notifications() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.mark_all_worker_notifications_read() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.clear_all_worker_notifications() TO authenticated, service_role;

-- 4. Tasks a worker marked "not interested"
CREATE TABLE public.hidden_tasks (
  worker_id uuid NOT NULL REFERENCES public.profiles(user_id) ON DELETE CASCADE,
  task_id uuid NOT NULL REFERENCES public.tasks(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (worker_id, task_id)
);
CREATE INDEX hidden_tasks_task_idx ON public.hidden_tasks (task_id);
GRANT SELECT, INSERT, DELETE ON public.hidden_tasks TO authenticated;
GRANT ALL ON public.hidden_tasks TO service_role;
ALTER TABLE public.hidden_tasks ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Members read their own hidden tasks" ON public.hidden_tasks FOR SELECT TO authenticated USING (worker_id = (SELECT auth.uid()));
CREATE POLICY "Members hide tasks for themselves" ON public.hidden_tasks FOR INSERT TO authenticated WITH CHECK (worker_id = (SELECT auth.uid()));
CREATE POLICY "Members unhide their own tasks" ON public.hidden_tasks FOR DELETE TO authenticated USING (worker_id = (SELECT auth.uid()));

CREATE OR REPLACE FUNCTION public.open_task_board(_fast boolean DEFAULT false)
 RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $function$
DECLARE uid uuid := (select auth.uid()); is_worker boolean;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Sign in required'; END IF;
  is_worker := public.active_role(uid)='worker';
  IF is_worker AND NOT public.worker_payout_verified(uid) THEN RAISE EXCEPTION 'Complete automated payout verification to start taking tasks.'; END IF;
  RETURN coalesce((SELECT jsonb_agg(jsonb_build_object(
      'id',t.id,'title',t.title,'description',t.description,'category',t.category,'tags',t.tags,
      'price',coalesce(t.approved_price,t.price),'deadline',t.deadline,'created_at',t.created_at,
      'client_name',coalesce(nullif(btrim(p.name),''),'Client'),'client_avatar_url',p.avatar_url,
      'is_funded',t.paid_at IS NOT NULL,
      'awaiting_decision',t.active_negotiation_id IS NOT NULL) ORDER BY t.created_at DESC, t.id)
    FROM public.tasks t
    LEFT JOIN public.profiles p ON p.user_id=t.client_id
    WHERE t.status='open' AND (t.deadline IS NULL OR t.deadline>now())
      AND (NOT is_worker OR t.client_id<>uid)
      AND NOT EXISTS(SELECT 1 FROM public.hidden_tasks h WHERE h.worker_id=uid AND h.task_id=t.id)
      AND (NOT _fast OR (t.deadline IS NOT NULL AND t.deadline - t.created_at <= public.fast_task_window()))), '[]'::jsonb);
END $function$;

CREATE OR REPLACE FUNCTION public.worker_task_feed()
 RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $function$
DECLARE uid uuid := (select auth.uid());
BEGIN
 IF uid IS NULL OR NOT EXISTS(SELECT 1 FROM public.user_roles WHERE user_id=uid AND role='worker') THEN RAISE EXCEPTION 'Workers only'; END IF;
 IF NOT public.worker_payout_verified(uid) THEN RAISE EXCEPTION 'Complete automated payout verification to start taking tasks.'; END IF;
 RETURN jsonb_build_object('tasks',coalesce((SELECT jsonb_agg(t ORDER BY t.created_at DESC,t.id) FROM public.tasks t WHERE t.status='open' AND t.client_id<>uid AND (t.deadline IS NULL OR t.deadline>now())
   AND NOT EXISTS(SELECT 1 FROM public.hidden_tasks h WHERE h.worker_id=uid AND h.task_id=t.id)),'[]'::jsonb),
 'hidden_high_value_count',0,'config',public.plan_config());
END $function$;

-- 5. Any secure link, and link-or-file submissions
CREATE OR REPLACE FUNCTION public.is_secure_link(_url text)
 RETURNS boolean LANGUAGE sql IMMUTABLE SET search_path TO '' AS $function$
  SELECT coalesce(btrim(_url) ~* '^https://[a-z0-9]([a-z0-9.-]*[a-z0-9])?\.[a-z]{2,}(:[0-9]+)?([/?#]\S*)?$', false) $function$;
COMMENT ON FUNCTION public.is_drive_link(text) IS 'DEPRECATED: replaced by is_secure_link (any https link is accepted)';

ALTER TABLE public.submissions DROP CONSTRAINT IF EXISTS submissions_check;
ALTER TABLE public.submissions ADD CONSTRAINT submissions_check CHECK (
  NULLIF(btrim(COALESCE(deliverable_text, '')), '') IS NOT NULL
  OR NULLIF(btrim(COALESCE(deliverable_url, '')), '') IS NOT NULL
  OR NULLIF(btrim(COALESCE(deliverable_file_path, '')), '') IS NOT NULL);

CREATE OR REPLACE FUNCTION public.submit_task_work(_task_id uuid, _deliverable_text text, _deliverable_url text, _deliverable_file_path text DEFAULT NULL::text)
 RETURNS submissions LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $function$
DECLARE
  current_user_id uuid := (SELECT auth.uid());
  new_submission public.submissions; t public.tasks;
  clean_text text := NULLIF(BTRIM(COALESCE(_deliverable_text, '')), '');
  clean_url text := NULLIF(BTRIM(COALESCE(_deliverable_url, '')), '');
  clean_file text := NULLIF(BTRIM(COALESCE(_deliverable_file_path, '')), '');
BEGIN
  IF clean_url IS NULL AND clean_file IS NULL THEN RAISE EXCEPTION 'Add a link to your work or upload a file'; END IF;
  IF clean_url IS NOT NULL AND (NOT public.is_secure_link(clean_url) OR length(clean_url) > 500) THEN RAISE EXCEPTION 'Links must start with https://'; END IF;
  IF clean_file IS NOT NULL AND split_part(clean_file, '/', 1) <> _task_id::text THEN RAISE EXCEPTION 'Invalid file'; END IF;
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

CREATE OR REPLACE FUNCTION public.add_dispute_evidence(_task_id uuid, _url text)
 RETURNS dispute_evidence_links LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $function$
DECLARE uid uuid := (select auth.uid()); t public.tasks; u text := btrim(coalesce(_url,'')); r public.dispute_evidence_links;
BEGIN
  IF NOT public.is_secure_link(u) OR length(u) > 500 THEN RAISE EXCEPTION 'Enter a link that starts with https://'; END IF;
  SELECT * INTO t FROM public.tasks WHERE id=_task_id;
  IF NOT FOUND OR t.status <> 'disputed' OR uid IS NULL OR (uid <> t.client_id AND uid IS DISTINCT FROM t.locked_by) THEN RAISE EXCEPTION 'Evidence can only be added to your disputed tasks'; END IF;
  IF (SELECT count(*) FROM public.dispute_evidence_links WHERE task_id=_task_id AND user_id=uid) >= 10 THEN RAISE EXCEPTION 'Evidence limit reached'; END IF;
  INSERT INTO public.dispute_evidence_links (task_id,user_id,party,url) VALUES (_task_id, uid, CASE WHEN uid=t.client_id THEN 'client' ELSE 'worker' END, u) RETURNING * INTO r;
  RETURN r;
END $function$;

-- 6. Staff lists show revoked access
CREATE OR REPLACE FUNCTION public.admin_report_list()
 RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO '' AS $function$
BEGIN
  IF NOT public.is_admin() THEN RAISE EXCEPTION 'Admins only'; END IF;
  RETURN coalesce((SELECT jsonb_agg(jsonb_build_object('id',r.id,'report_code',r.report_code,'reason',r.reason,'description',r.description,'status',r.status,'created_at',r.created_at,'task_id',r.task_id,'task_title',t.title,
    'reporter_name',a.name,'reporter_email',a.email,'reported_name',b.name,'reported_email',b.email,'reported_user_id',r.reported_user_id,'reported_access_revoked',coalesce(b.access_revoked,false)) ORDER BY r.created_at DESC)
    FROM public.reports r LEFT JOIN public.profiles a ON a.user_id=r.reporter_id LEFT JOIN public.profiles b ON b.user_id=r.reported_user_id LEFT JOIN public.tasks t ON t.id=r.task_id), '[]'::jsonb);
END $function$;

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
 coalesce(p.payment_method_on_file,false) AS payment_method_on_file,
 coalesce(p.access_revoked,false) AS access_revoked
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