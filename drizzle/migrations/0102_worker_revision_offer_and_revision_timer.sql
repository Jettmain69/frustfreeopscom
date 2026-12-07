ALTER TABLE public.revision_rounds ADD COLUMN initiated_by text NOT NULL DEFAULT 'client' CHECK (initiated_by IN ('client','worker'));

CREATE OR REPLACE FUNCTION public.offer_revision_round(_task_id uuid, _note text, _url text DEFAULT NULL)
 RETURNS public.revision_rounds
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE uid uuid := (select auth.uid()); c text := NULLIF(btrim(coalesce(_note,'')),''); u text := NULLIF(btrim(coalesce(_url,'')),''); t public.tasks; r public.revision_rounds;
BEGIN
 IF uid IS NULL THEN RAISE EXCEPTION 'Sign in first'; END IF;
 IF EXISTS(SELECT 1 FROM public.profiles WHERE user_id=uid AND access_revoked) THEN RAISE EXCEPTION 'This account''s access has been revoked. Contact support.'; END IF;
 IF c IS NULL OR length(c) > 2000 THEN RAISE EXCEPTION 'Describe the revision you are offering (up to 2000 characters)'; END IF;
 IF u IS NOT NULL AND (NOT public.is_secure_link(u) OR length(u) > 500) THEN RAISE EXCEPTION 'Links must start with https://'; END IF;
 SELECT * INTO t FROM public.tasks WHERE id=_task_id AND locked_by=uid FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Task not found'; END IF;
 IF t.status<>'approved' THEN RAISE EXCEPTION 'A revision round opens once the work has been submitted and approved'; END IF;
 IF t.auto_approved_at IS NOT NULL THEN RAISE EXCEPTION 'This work was approved automatically after 24 hours without a review, so no further revisions are allowed'; END IF;
 IF EXISTS(SELECT 1 FROM public.revision_rounds WHERE task_id=t.id AND status IN ('requested','responded')) THEN RAISE EXCEPTION 'Finish the current revision round before starting another'; END IF;
 -- The worker's offer is already their response, so the round waits for the client's decision (close_revision_round).
 INSERT INTO public.revision_rounds(task_id,client_id,worker_id,request_note,status,response_note,response_url,responded_at,initiated_by)
 VALUES(t.id,t.client_id,uid,c,'responded',c,u,now(),'worker') RETURNING * INTO r;
 INSERT INTO public.worker_notifications(worker_id,task_id,kind,title,body) VALUES
  (t.client_id,t.id,'revision_responded',t.title,'The worker offered a revision on this approved task. Open the Revision Round tab to approve or decline it.'),
  (uid,t.id,'revision_responded',t.title,'Your revision offer was sent. The client will approve or decline it.')
 ON CONFLICT(worker_id,task_id,kind) DO UPDATE SET read_at=NULL, created_at=now(), body=EXCLUDED.body;
 RETURN r;
END $function$;
REVOKE ALL ON FUNCTION public.offer_revision_round(uuid, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.offer_revision_round(uuid, text, text) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.sync_deadline_reminders_for(_uid uuid)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE uid uuid := _uid; t record; due timestamptz; total interval; n integer := 0; k text; fire timestamptz; label text; c integer;
BEGIN
 IF uid IS NULL THEN RETURN 0; END IF;
 FOR t IN SELECT id, title, locked_at, deadline, lock_expires_at, revision_note FROM public.tasks WHERE locked_by = uid AND status = 'locked' AND locked_at IS NOT NULL LOOP
  -- Work sent back for changes runs on the new lock window; the original deadline may already have passed (workTimerEnd mirrors this).
  due := CASE WHEN t.revision_note IS NOT NULL AND t.lock_expires_at IS NOT NULL THEN t.lock_expires_at
              ELSE LEAST(COALESCE(t.deadline, t.lock_expires_at), COALESCE(t.lock_expires_at, t.deadline)) END;
  CONTINUE WHEN due IS NULL OR now() >= due;
  total := due - t.locked_at;
  FOREACH k IN ARRAY ARRAY['deadline_half','deadline_24h','deadline_2h'] LOOP
   fire := CASE k WHEN 'deadline_half' THEN t.locked_at + total / 2
                  WHEN 'deadline_24h' THEN CASE WHEN total > interval '24 hours' THEN due - interval '24 hours' END
                  ELSE CASE WHEN total > interval '2 hours' THEN due - interval '2 hours' END END;
   CONTINUE WHEN fire IS NULL OR now() < fire;
   label := CASE WHEN due - now() >= interval '1 hour' THEN floor(extract(epoch FROM due - now()) / 3600)::int || 'h ' || floor(mod(extract(epoch FROM due - now())::numeric, 3600) / 60)::int || 'm'
                 ELSE greatest(1, floor(extract(epoch FROM due - now()) / 60)::int) || 'm' END;
   INSERT INTO public.worker_notifications(worker_id, task_id, kind, title, body)
   VALUES (uid, t.id, k, t.title, 'Deadline reminder: ' || label || ' remaining. Submit your work before ' || to_char(due AT TIME ZONE 'UTC', 'Mon DD, HH24:MI') || ' UTC.')
   ON CONFLICT (worker_id, task_id, kind) DO NOTHING;
   GET DIAGNOSTICS c = ROW_COUNT; n := n + c;
  END LOOP;
 END LOOP;
 RETURN n;
END; $function$;