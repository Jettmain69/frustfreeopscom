-- The doorbell still carries no record data: only the kind of change, so a screen reloads just what that kind can affect.
CREATE OR REPLACE FUNCTION public.ring_users() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE r jsonb; o jsonb; ids uuid[] := '{}'; a text; i int; board boolean := false; u uuid; tid uuid; msg jsonb;
BEGIN
  BEGIN
    IF TG_OP = 'DELETE' THEN r := to_jsonb(OLD); ELSE r := to_jsonb(NEW); END IF;
    IF TG_OP = 'UPDATE' THEN o := to_jsonb(OLD); END IF;
    -- A chat alert is part of its message, not a separate change.
    msg := jsonb_build_object('scope', CASE WHEN TG_TABLE_NAME = 'worker_notifications' AND r->>'kind' = 'new_message' THEN 'task_messages'
      ELSE regexp_replace(TG_NAME, '^ring_', '') END);
    FOR i IN 0..TG_NARGS-1 LOOP
      a := TG_ARGV[i];
      IF a = '@task' THEN
        tid := CASE WHEN TG_TABLE_NAME = 'tasks' THEN (r->>'id')::uuid ELSE (r->>'task_id')::uuid END;
        ids := ids || ARRAY(SELECT x FROM public.tasks t, unnest(ARRAY[t.client_id, t.locked_by]) x WHERE t.id = tid);
      ELSIF a = '@negotiation' THEN
        IF r->>'negotiation_id' IS NOT NULL THEN
          ids := ids || ARRAY(SELECT x FROM public.task_negotiations n, unnest(ARRAY[n.client_id, n.worker_id]) x WHERE n.id = (r->>'negotiation_id')::uuid);
        END IF;
      ELSIF a = '@quote' THEN
        ids := ids || ARRAY(SELECT q.client_id FROM public.quote_requests q WHERE q.id = (r->>'quote_request_id')::uuid);
      ELSIF a = '@staff' THEN
        ids := ids || ARRAY(SELECT s.user_id FROM public.user_team_roles s);
      ELSIF a = '@board' THEN
        board := TG_OP = 'INSERT' OR r->>'status' = 'open' OR o->>'status' = 'open';
      ELSE
        ids := ids || (r->>a)::uuid;
        IF o IS NOT NULL THEN ids := ids || (o->>a)::uuid; END IF;
      END IF;
    END LOOP;
    FOR u IN SELECT DISTINCT x FROM unnest(ids) x WHERE x IS NOT NULL ORDER BY x LOOP
      PERFORM realtime.send(msg, 'ring', 'user:' || u::text, true);
    END LOOP;
    IF board THEN PERFORM realtime.send(msg, 'ring', 'board', true); END IF;
  EXCEPTION WHEN OTHERS THEN NULL; -- a missed ring must never undo the change that caused it
  END;
  RETURN NULL;
END $$;
REVOKE ALL ON FUNCTION public.ring_users() FROM PUBLIC, anon, authenticated;

-- Ring on a real payout status change, whichever statement caused it, and never on an unchanged rewrite.
DROP TRIGGER ring_worker_check ON public.profiles;
CREATE TRIGGER ring_worker_check AFTER UPDATE ON public.profiles FOR EACH ROW
WHEN (OLD.payout_account_state IS DISTINCT FROM NEW.payout_account_state OR OLD.payout_method_status IS DISTINCT FROM NEW.payout_method_status)
EXECUTE FUNCTION public.ring_users('user_id');

-- Start from the reader's own conversations, then apply the same read rules once per conversation instead of once per message.
CREATE OR REPLACE FUNCTION public.task_message_unread()
RETURNS TABLE(task_id uuid, negotiation_id uuid, unread bigint)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO '' AS $$
 WITH mine AS (
  SELECT t.id FROM public.tasks t WHERE t.client_id=(SELECT auth.uid())
  UNION SELECT a.task_id FROM public.task_assignments a WHERE a.worker_id=(SELECT auth.uid())
  UNION SELECT n.task_id FROM public.task_negotiations n WHERE n.worker_id=(SELECT auth.uid()) OR n.client_id=(SELECT auth.uid())
 ), threads AS (
  SELECT m.task_id,m.negotiation_id FROM mine JOIN public.task_messages m ON m.task_id=mine.id
  UNION SELECT m.task_id,m.negotiation_id FROM public.task_messages m
   WHERE (SELECT public.is_admin() OR public.team_can('disputes'))
 ), readable AS MATERIALIZED (
  SELECT th.task_id,th.negotiation_id FROM threads th WHERE (SELECT auth.uid()) IS NOT NULL
   AND CASE WHEN th.negotiation_id IS NULL THEN public.can_read_task_thread(th.task_id) ELSE public.can_read_negotiation(th.negotiation_id) END
 )
 SELECT m.task_id,m.negotiation_id,count(*) FROM readable x
 JOIN public.task_messages m ON m.task_id=x.task_id AND m.negotiation_id IS NOT DISTINCT FROM x.negotiation_id
 WHERE m.sender_id<>(SELECT auth.uid())
 AND NOT EXISTS(SELECT 1 FROM public.task_message_reads r WHERE r.user_id=(SELECT auth.uid()) AND r.message_id=m.id)
 GROUP BY m.task_id,m.negotiation_id;
$$;