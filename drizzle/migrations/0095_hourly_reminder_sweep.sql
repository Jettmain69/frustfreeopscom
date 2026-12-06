CREATE FUNCTION public.sync_deadline_reminders_for(_uid uuid) RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE uid uuid := _uid; t record; due timestamptz; total interval; n integer := 0; k text; fire timestamptz; label text; c integer;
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
REVOKE ALL ON FUNCTION public.sync_deadline_reminders_for(uuid) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.sync_deadline_reminders_for(uuid) TO service_role;

CREATE FUNCTION public.sync_phase_reminders_for(_uid uuid) RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE uid uuid := _uid; r record; n integer := 0; c integer; msg text;
BEGIN
  IF uid IS NULL THEN RETURN 0; END IF;
  FOR r IN
    SELECT DISTINCT ON (t.id) t.id AS task_id, t.title AS task_title, t.locked_at, m.sequence, m.title, m.target_date,
           (m.sequence = (SELECT max(x.sequence) FROM public.blueprint_milestones x WHERE x.blueprint_id = b.id)) AS is_final
    FROM public.tasks t
    JOIN public.project_blueprints b ON b.task_id = t.id AND b.status = 'agreed' AND b.worker_id = uid
    JOIN public.blueprint_milestones m ON m.blueprint_id = b.id AND m.status IN ('pending','revision_requested')
    WHERE t.locked_by = uid AND t.status = 'locked' AND t.locked_at IS NOT NULL AND m.target_date IS NOT NULL
    ORDER BY t.id, m.sequence
  LOOP
    CONTINUE WHEN now() < r.target_date - LEAST(interval '24 hours', GREATEST(r.target_date - r.locked_at, interval '0') / 2);
    msg := 'Phase ' || r.sequence || ' ("' || r.title || '") ' ||
      CASE WHEN now() >= r.target_date THEN 'has reached its due time.' ELSE 'is due soon.' END || ' ' ||
      CASE WHEN r.is_final THEN 'Upload the delivered work in the Progress tab to send the project for review.'
           ELSE 'Upload your work for this phase or mark it complete in the Progress tab.' END;
    INSERT INTO public.worker_notifications(worker_id, task_id, kind, title, body) VALUES (uid, r.task_id, 'phase_due', r.task_title, msg)
    ON CONFLICT (worker_id, task_id, kind) DO UPDATE SET read_at = NULL, cleared_at = NULL, created_at = now(), body = EXCLUDED.body
      WHERE public.worker_notifications.body IS DISTINCT FROM EXCLUDED.body;
    GET DIAGNOSTICS c = ROW_COUNT; n := n + c;
  END LOOP;
  RETURN n;
END $$;
REVOKE ALL ON FUNCTION public.sync_phase_reminders_for(uuid) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.sync_phase_reminders_for(uuid) TO service_role;

-- The member-facing functions keep their names and behaviour; the rules now live once, in the _for versions.
CREATE OR REPLACE FUNCTION public.sync_deadline_reminders() RETURNS integer LANGUAGE sql SECURITY DEFINER SET search_path TO '' AS $$
  SELECT public.sync_deadline_reminders_for((SELECT auth.uid()))
$$;
CREATE OR REPLACE FUNCTION public.sync_phase_reminders() RETURNS integer LANGUAGE sql SECURITY DEFINER SET search_path TO '' AS $$
  SELECT public.sync_phase_reminders_for((SELECT auth.uid()))
$$;

-- Hourly background check: every worker with ongoing work, so reminders exist (and push) with the app closed.
CREATE FUNCTION public.sync_all_reminders() RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE w uuid; n integer := 0;
BEGIN
  FOR w IN SELECT DISTINCT locked_by FROM public.tasks WHERE status = 'locked' AND locked_by IS NOT NULL LOOP
    BEGIN
      n := n + public.sync_deadline_reminders_for(w) + public.sync_phase_reminders_for(w);
    EXCEPTION WHEN OTHERS THEN NULL; -- one worker's problem must not stop the others
    END;
  END LOOP;
  RETURN n;
END $$;
REVOKE ALL ON FUNCTION public.sync_all_reminders() FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.sync_all_reminders() TO service_role;