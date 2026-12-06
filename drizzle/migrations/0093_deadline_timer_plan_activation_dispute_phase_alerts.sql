-- 1. Work timer follows the task deadline on every lock path.
CREATE OR REPLACE FUNCTION public.align_lock_with_deadline() RETURNS trigger LANGUAGE plpgsql SET search_path TO '' AS $$
BEGIN
  IF NEW.status = 'locked' AND NEW.lock_expires_at IS NOT NULL AND NEW.lock_expires_at IS DISTINCT FROM OLD.lock_expires_at
     AND NEW.deadline IS NOT NULL AND NEW.deadline > NEW.lock_expires_at THEN
    NEW.lock_expires_at := NEW.deadline;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER align_lock_with_deadline BEFORE UPDATE ON public.tasks FOR EACH ROW EXECUTE FUNCTION public.align_lock_with_deadline();
REVOKE EXECUTE ON FUNCTION public.align_lock_with_deadline() FROM public, anon, authenticated;

-- 2. The plan prepared at posting becomes active when the task locks to a worker.
CREATE OR REPLACE FUNCTION public.activate_task_blueprint_internal(_task_id uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE t public.tasks; bid uuid;
BEGIN
  SELECT * INTO t FROM public.tasks WHERE id = _task_id;
  IF NOT FOUND OR t.locked_by IS NULL THEN RETURN; END IF;
  UPDATE public.project_blueprints SET worker_id = t.locked_by WHERE task_id = t.id AND status = 'proposed' AND worker_id IS NULL RETURNING id INTO bid;
  IF bid IS NULL THEN SELECT id INTO bid FROM public.project_blueprints WHERE task_id = t.id AND status = 'proposed' AND worker_id = t.locked_by; END IF;
  IF bid IS NULL THEN RETURN; END IF;
  UPDATE public.blueprint_milestones SET worker_id = t.locked_by WHERE blueprint_id = bid AND worker_id IS NULL;
  PERFORM public.confirm_blueprint_internal(bid, t.client_id);
  PERFORM public.confirm_blueprint_internal(bid, t.locked_by);
END $$;
REVOKE EXECUTE ON FUNCTION public.activate_task_blueprint_internal(uuid) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.activate_task_blueprint_internal(uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.activate_blueprint_on_lock() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
BEGIN
  IF NEW.status = 'locked' AND NEW.locked_by IS NOT NULL AND (OLD.status <> 'locked' OR OLD.locked_by IS DISTINCT FROM NEW.locked_by) THEN
    BEGIN
      PERFORM public.activate_task_blueprint_internal(NEW.id);
    EXCEPTION WHEN OTHERS THEN
      -- A lock must never fail because of the plan.
      RAISE WARNING 'Milestone plan for task % was not activated: %', NEW.id, SQLERRM;
    END;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER activate_blueprint_on_lock AFTER UPDATE ON public.tasks FOR EACH ROW EXECUTE FUNCTION public.activate_blueprint_on_lock();
REVOKE EXECUTE ON FUNCTION public.activate_blueprint_on_lock() FROM public, anon, authenticated;

-- 3. Clearer acceptance wording.
CREATE OR REPLACE FUNCTION public.lock_task_to_worker_internal(_task_id uuid, _worker_id uuid)
 RETURNS tasks LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $function$
DECLARE t public.tasks;
BEGIN
 SELECT * INTO t FROM public.tasks WHERE id=_task_id;
 IF t.paid_at IS NULL OR t.payment_reference IS NULL THEN RAISE EXCEPTION 'Payment must be confirmed before work starts'; END IF;
 UPDATE public.tasks SET status='locked', locked_by=_worker_id, locked_at=now(), active_negotiation_id=NULL,
  lock_expires_at = now() + CASE WHEN t.price < 20 THEN interval '2 hours' ELSE interval '24 hours' END
 WHERE id=_task_id RETURNING * INTO t;
 INSERT INTO public.worker_notifications(worker_id,task_id,kind,title,body) VALUES
  (_worker_id,t.id,'direct_selected',t.title,'The client accepted your request. The task is now yours, the timer runs until the deadline and chat is open.'),
  (t.client_id,t.id,'worker_assigned',t.title,'Your task is accepted: a worker is now assigned and working on it. Chat is open.')
 ON CONFLICT(worker_id,task_id,kind) DO UPDATE SET read_at=NULL, cleared_at=NULL, created_at=now(), body=EXCLUDED.body;
 RETURN t;
END $function$;

-- 4. Both sides hear about a dispute, the person who raised it included.
CREATE OR REPLACE FUNCTION public.notify_dispute_opened() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $function$
BEGIN
  IF NEW.status::text = 'disputed' AND OLD.status::text <> 'disputed' THEN
    INSERT INTO public.worker_notifications(worker_id,task_id,kind,title,body)
    SELECT DISTINCT who, NEW.id, 'dispute_opened', NEW.title,
      CASE WHEN who = NEW.dispute_raised_by THEN 'Your dispute was raised and sent to our team for review. Open the task to add your evidence.'
           ELSE CASE WHEN NEW.dispute_raised_by = NEW.client_id THEN 'The client raised a dispute on this task.'
                     WHEN NEW.dispute_raised_by = NEW.locked_by THEN 'The worker raised a dispute on this task.'
                     ELSE 'A dispute was raised on this task.' END || ' Our team will review it. Open the task to add your evidence.' END
    FROM unnest(ARRAY[NEW.client_id, NEW.locked_by]) AS who
    WHERE who IS NOT NULL
    ON CONFLICT (worker_id,task_id,kind) DO UPDATE SET read_at=NULL, cleared_at=NULL, created_at=now(), title=EXCLUDED.title, body=EXCLUDED.body;
  END IF;
  RETURN NEW;
END $function$;

-- 5. Phase due reminders for the assigned worker (created when notifications load, no scheduled job).
ALTER TABLE public.worker_notifications DROP CONSTRAINT worker_notifications_kind_check;
ALTER TABLE public.worker_notifications ADD CONSTRAINT worker_notifications_kind_check CHECK (kind = ANY (ARRAY['premium_match','premium_selected','direct_selected','deadline_half','deadline_24h','deadline_2h','call_booked','budget_proposed','agreement_ready','task_cancelled','not_a_fit','work_submitted','worker_interested','worker_assigned','meeting_link','work_started','revision_requested','revision_responded','revision_decided','worker_declined','new_message','dispute_opened','blueprint_ready','milestone_submitted','milestone_reviewed','recording_added','reopen_requested','reopen_offer','reopen_agreed','reopen_declined','work_rejected','auto_approved','phase_due']));

CREATE OR REPLACE FUNCTION public.sync_phase_reminders() RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE uid uuid := (select auth.uid()); r record; n integer := 0; c integer; msg text;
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
REVOKE EXECUTE ON FUNCTION public.sync_phase_reminders() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.sync_phase_reminders() TO authenticated, service_role;

-- 6. Ongoing tasks: the timer follows the deadline and the plan made at posting becomes active.
UPDATE public.tasks SET lock_expires_at = deadline WHERE status = 'locked' AND lock_expires_at IS NOT NULL AND deadline IS NOT NULL AND deadline > lock_expires_at;
DO $$ DECLARE r record; BEGIN
  FOR r IN SELECT id FROM public.tasks WHERE status = 'locked' AND locked_by IS NOT NULL LOOP
    PERFORM public.activate_task_blueprint_internal(r.id);
  END LOOP;
END $$;