ALTER TABLE public.worker_notifications DROP CONSTRAINT IF EXISTS worker_notifications_kind_check;
ALTER TABLE public.worker_notifications ADD CONSTRAINT worker_notifications_kind_check CHECK (kind IN ('premium_match','premium_selected','deadline_half','deadline_24h','deadline_2h'));

CREATE FUNCTION public.sync_deadline_reminders() RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE uid uuid := (select auth.uid()); t record; due timestamptz; total interval; n integer := 0; k text; fire timestamptz; label text; c integer;
BEGIN
 IF uid IS NULL THEN RETURN 0; END IF;
 FOR t IN SELECT id, title, locked_at, deadline, lock_expires_at FROM public.tasks WHERE locked_by = uid AND status = 'locked' AND locked_at IS NOT NULL LOOP
  due := LEAST(COALESCE(t.deadline, t.lock_expires_at), COALESCE(t.lock_expires_at, t.deadline));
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
END; $$;
REVOKE EXECUTE ON FUNCTION public.sync_deadline_reminders() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.sync_deadline_reminders() TO authenticated, service_role;