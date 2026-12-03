ALTER TABLE public.worker_notifications DROP CONSTRAINT worker_notifications_kind_check;
ALTER TABLE public.worker_notifications ADD CONSTRAINT worker_notifications_kind_check CHECK (kind = ANY (ARRAY['premium_match','premium_selected','direct_selected','deadline_half','deadline_24h','deadline_2h','call_booked','budget_proposed','agreement_ready','task_cancelled','not_a_fit','work_submitted','worker_interested','worker_assigned','meeting_link','work_started','revision_requested','revision_responded','revision_decided','worker_declined','new_message','dispute_opened']));

-- Who raised the dispute (client or worker); stamped by trigger so every dispute path is covered.
ALTER TABLE public.tasks ADD COLUMN dispute_raised_by uuid;

CREATE FUNCTION public.stamp_dispute_raiser() RETURNS trigger LANGUAGE plpgsql SET search_path TO '' AS $$
BEGIN
  IF NEW.status::text = 'disputed' AND OLD.status::text <> 'disputed' THEN NEW.dispute_raised_by := (SELECT auth.uid()); END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER stamp_dispute_raiser BEFORE UPDATE OF status ON public.tasks FOR EACH ROW EXECUTE FUNCTION public.stamp_dispute_raiser();

-- The other side of the task hears about a new dispute.
CREATE FUNCTION public.notify_dispute_opened() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
BEGIN
  IF NEW.status::text = 'disputed' AND OLD.status::text <> 'disputed' THEN
    INSERT INTO public.worker_notifications(worker_id,task_id,kind,title,body)
    SELECT DISTINCT who, NEW.id, 'dispute_opened', NEW.title,
      CASE WHEN NEW.dispute_raised_by = NEW.client_id THEN 'The client raised a dispute on this task.'
           WHEN NEW.dispute_raised_by = NEW.locked_by THEN 'The worker raised a dispute on this task.'
           ELSE 'A dispute was raised on this task.' END || ' Our team will review it. Open the task to add your evidence.'
    FROM unnest(ARRAY[NEW.client_id, NEW.locked_by]) AS who
    WHERE who IS NOT NULL AND who IS DISTINCT FROM NEW.dispute_raised_by
    ON CONFLICT (worker_id,task_id,kind) DO UPDATE SET read_at=NULL, created_at=now(), title=EXCLUDED.title, body=EXCLUDED.body;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER notify_dispute_opened AFTER UPDATE OF status ON public.tasks FOR EACH ROW EXECUTE FUNCTION public.notify_dispute_opened();
REVOKE EXECUTE ON FUNCTION public.stamp_dispute_raiser() FROM public, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.notify_dispute_opened() FROM public, anon, authenticated;

-- A worker raises a dispute on their own assignment, before the work is approved.
CREATE FUNCTION public.worker_raise_dispute(_task_id uuid, _reason text) RETURNS public.tasks
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE uid uuid := (SELECT auth.uid()); c text := NULLIF(BTRIM(COALESCE(_reason,'')),''); t public.tasks; result public.tasks;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Sign in first'; END IF;
  IF c IS NULL OR length(c) < 10 THEN RAISE EXCEPTION 'Explain what went wrong (at least 10 characters)'; END IF;
  IF length(c) > 2000 THEN RAISE EXCEPTION 'Reason is too long'; END IF;
  SELECT * INTO t FROM public.tasks WHERE id=_task_id AND locked_by=uid FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'This task is not assigned to you'; END IF;
  IF t.status::text NOT IN ('locked','submitted') THEN RAISE EXCEPTION 'A dispute can only be raised while the task is in progress or awaiting review'; END IF;
  UPDATE public.tasks SET status='disputed'::public.task_status, flagged_for_admin=true, dispute_reason=c, support_alerted_at=now()
  WHERE id=t.id RETURNING * INTO result;
  RETURN result;
END $$;
REVOKE EXECUTE ON FUNCTION public.worker_raise_dispute(uuid,text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.worker_raise_dispute(uuid,text) TO authenticated, service_role;

-- Every chat message notifies the other participant (one alert per task, refreshed by each new message).
CREATE FUNCTION public.notify_task_message() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE t public.tasks; w uuid;
BEGIN
  SELECT * INTO t FROM public.tasks WHERE id=NEW.task_id;
  IF NOT FOUND THEN RETURN NEW; END IF;
  IF NEW.negotiation_id IS NOT NULL THEN SELECT n.worker_id INTO w FROM public.task_negotiations n WHERE n.id=NEW.negotiation_id; END IF;
  w := COALESCE(w, t.locked_by);
  INSERT INTO public.worker_notifications(worker_id,task_id,kind,title,body)
  SELECT DISTINCT who, t.id, 'new_message', t.title, NEW.sender_name || ' sent you a message. Open the task chat to read and reply.'
  FROM unnest(ARRAY[t.client_id, w]) AS who
  WHERE who IS NOT NULL AND who <> NEW.sender_id
  ON CONFLICT (worker_id,task_id,kind) DO UPDATE SET read_at=NULL, created_at=now(), title=EXCLUDED.title, body=EXCLUDED.body;
  RETURN NEW;
END $$;
CREATE TRIGGER notify_task_message AFTER INSERT ON public.task_messages FOR EACH ROW EXECUTE FUNCTION public.notify_task_message();
REVOKE EXECUTE ON FUNCTION public.notify_task_message() FROM public, anon, authenticated;

-- A client's profile for the workers on their tasks: listing fields only, never email or phone.
CREATE FUNCTION public.client_public_profile(_client_id uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO '' AS $$
DECLARE uid uuid := (SELECT auth.uid()); result jsonb;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Sign in required'; END IF;
  IF uid <> _client_id AND NOT public.is_admin() AND NOT EXISTS(
    SELECT 1 FROM public.tasks t WHERE t.client_id=_client_id AND (
      t.locked_by=uid
      OR EXISTS(SELECT 1 FROM public.task_assignments a WHERE a.task_id=t.id AND a.worker_id=uid)
      OR EXISTS(SELECT 1 FROM public.task_agreements g WHERE g.task_id=t.id AND g.worker_id=uid))
  ) THEN RAISE EXCEPTION 'You can view a client''s profile once you are assigned to one of their tasks'; END IF;
  SELECT jsonb_build_object(
    'user_id',p.user_id,'name',p.name,'avatar_url',p.avatar_url,'country',p.country,'joined_at',p.created_at,'last_seen_at',p.last_seen_at,
    'business_name',p.business_name,'typical_needs',p.typical_needs,
    'verified',p.identity_verification_status='verified',
    'tasks_posted',(SELECT count(*) FROM public.tasks t WHERE t.client_id=p.user_id AND t.status::text IN ('open','locked','submitted','approved','disputed','resolved','agreement_pending','scheduling_open','price_finalized')),
    'tasks_completed',(SELECT count(*) FROM public.tasks t WHERE t.client_id=p.user_id AND t.status::text IN ('approved','resolved')),
    'rating_avg',(SELECT round(avg(r.factor_average),2) FROM public.ratings r JOIN public.tasks t ON t.id=r.task_id AND t.client_id=p.user_id WHERE r.ratee_id=p.user_id AND public.rating_is_visible(r.status,r.created_at)),
    'rating_count',(SELECT count(*) FROM public.ratings r JOIN public.tasks t ON t.id=r.task_id AND t.client_id=p.user_id WHERE r.ratee_id=p.user_id AND public.rating_is_visible(r.status,r.created_at))
  ) INTO result FROM public.profiles p WHERE p.user_id=_client_id;
  IF result IS NULL THEN RAISE EXCEPTION 'Client not found'; END IF;
  RETURN result;
END $$;
REVOKE EXECUTE ON FUNCTION public.client_public_profile(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.client_public_profile(uuid) TO authenticated, service_role;

-- A worker's rating and how many ratings it is based on, for the client's approval confirmation.
CREATE FUNCTION public.worker_rating_summary(_worker_id uuid) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO '' AS $$
  SELECT jsonb_build_object('name',p.name,'rating_avg',public.public_worker_rating(p.user_id),
    'rating_count',(SELECT count(*) FROM public.ratings r WHERE r.ratee_id=p.user_id AND public.rating_is_visible(r.status,r.created_at)))
  FROM public.profiles p
  WHERE p.user_id=_worker_id AND (SELECT auth.uid()) IS NOT NULL
    AND (p.user_id=(SELECT auth.uid()) OR EXISTS(SELECT 1 FROM public.tasks t WHERE t.locked_by=p.user_id AND t.client_id=(SELECT auth.uid())));
$$;
REVOKE EXECUTE ON FUNCTION public.worker_rating_summary(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.worker_rating_summary(uuid) TO authenticated, service_role;