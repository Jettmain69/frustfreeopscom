ALTER TABLE public.task_messages ADD COLUMN contact_flagged boolean NOT NULL DEFAULT false, ADD COLUMN flag_reasons text[] NOT NULL DEFAULT '{}';
CREATE INDEX task_messages_flagged_idx ON public.task_messages (created_at DESC) WHERE contact_flagged;

CREATE OR REPLACE FUNCTION public.message_contact_flags(_body text) RETURNS text[] LANGUAGE sql IMMUTABLE SET search_path TO '' AS $$
  SELECT array_remove(ARRAY[
    CASE WHEN _body ~* '[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}' THEN 'email' END,
    CASE WHEN EXISTS (SELECT 1 FROM regexp_matches(_body, '\+?\(?\d[\d\s().-]{6,}\d', 'g') m WHERE length(regexp_replace(m[1], '\D', '', 'g')) >= 8) THEN 'phone' END,
    CASE WHEN _body ~* '(\m(whats\s?app|telegram|signal|viber|wechat|skype|discord|snapchat|kik|imessage|messenger)\M|wa\.me|t\.me/)' THEN 'external_app' END
  ], NULL)
$$;

CREATE OR REPLACE FUNCTION public.send_task_message(_task_id uuid, _body text)
 RETURNS task_messages LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $function$
DECLARE t public.tasks; result public.task_messages; sender_name text; flags text[];
BEGIN
 SELECT * INTO t FROM public.tasks WHERE id = _task_id FOR UPDATE;
 IF NOT FOUND OR (select auth.uid()) IS NULL OR t.locked_by IS NULL OR t.status::text NOT IN ('locked','submitted','approved','disputed') OR ((select auth.uid()) <> t.client_id AND (select auth.uid()) <> t.locked_by) THEN RAISE EXCEPTION 'Only current task participants can message after locking and before resolution'; END IF;
 IF _body IS NULL OR length(btrim(_body)) NOT BETWEEN 1 AND 5000 THEN RAISE EXCEPTION 'Enter a message up to 5000 characters'; END IF;
 SELECT p.name INTO sender_name FROM public.profiles p WHERE p.user_id = (select auth.uid());
 flags := public.message_contact_flags(btrim(_body));
 INSERT INTO public.task_messages(task_id, sender_id, sender_name, body, contact_flagged, flag_reasons)
 VALUES(_task_id, (select auth.uid()), COALESCE(sender_name, 'Participant'), btrim(_body), cardinality(flags) > 0, flags) RETURNING * INTO result;
 RETURN result;
END; $function$;

CREATE OR REPLACE FUNCTION public.lock_task(_task_id uuid)
 RETURNS tasks LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $function$
DECLARE
  current_user_id uuid := (SELECT auth.uid());
  locked_task public.tasks;
BEGIN
  IF current_user_id IS NULL OR NOT EXISTS (
    SELECT 1 FROM public.user_roles WHERE user_id = current_user_id AND role = 'worker'::public.app_role
  ) THEN
    RAISE EXCEPTION 'Only workers can lock tasks';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE user_id = current_user_id AND whop_account_id IS NOT NULL AND whop_verification_status = 'approved') THEN
    RAISE EXCEPTION 'Complete payout verification before accepting tasks';
  END IF;
  PERFORM public.release_expired_locks();
  UPDATE public.tasks
  SET status = 'locked'::public.task_status, locked_by = current_user_id, locked_at = now(),
      lock_expires_at = now() + CASE WHEN price < 20 THEN interval '2 hours' ELSE interval '24 hours' END
  WHERE id = _task_id AND status = 'open'::public.task_status
  RETURNING * INTO locked_task;
  IF NOT FOUND THEN RAISE EXCEPTION 'This task is no longer available'; END IF;
  RETURN locked_task;
END; $function$;

CREATE OR REPLACE FUNCTION public.admin_flagged_messages(_page integer DEFAULT 0)
 RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO '' AS $$
BEGIN
  IF NOT public.is_admin() THEN RAISE EXCEPTION 'Admin access required'; END IF;
  RETURN jsonb_build_object(
    'total', (SELECT count(*) FROM public.task_messages WHERE contact_flagged),
    'messages', COALESCE((SELECT jsonb_agg(row_to_json(x) ORDER BY x.created_at DESC) FROM (
      SELECT m.id, m.task_id, t.title AS task_title, m.sender_id, m.sender_name, m.body, m.flag_reasons, m.created_at
      FROM public.task_messages m JOIN public.tasks t ON t.id = m.task_id
      WHERE m.contact_flagged ORDER BY m.created_at DESC, m.id LIMIT 25 OFFSET GREATEST(_page, 0) * 25) x), '[]'::jsonb));
END; $$;
REVOKE EXECUTE ON FUNCTION public.admin_flagged_messages(integer) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.admin_flagged_messages(integer) TO authenticated;
REVOKE EXECUTE ON FUNCTION public.message_contact_flags(text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.message_contact_flags(text) TO authenticated, service_role;