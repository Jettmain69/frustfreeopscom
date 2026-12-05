CREATE OR REPLACE FUNCTION public.ring_users() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE r jsonb; o jsonb; ids uuid[] := '{}'; a text; i int; board boolean := false; u uuid; tid uuid;
BEGIN
  BEGIN
    IF TG_OP = 'DELETE' THEN r := to_jsonb(OLD); ELSE r := to_jsonb(NEW); END IF;
    IF TG_OP = 'UPDATE' THEN o := to_jsonb(OLD); END IF;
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
      PERFORM realtime.send('{}'::jsonb, 'ring', 'user:' || u::text, true);
    END LOOP;
    IF board THEN PERFORM realtime.send('{}'::jsonb, 'ring', 'board', true); END IF;
  EXCEPTION WHEN OTHERS THEN NULL; -- a missed ring must never undo the change that caused it
  END;
  RETURN NULL;
END $$;
REVOKE ALL ON FUNCTION public.ring_users() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER ring_tasks AFTER INSERT OR UPDATE ON public.tasks FOR EACH ROW EXECUTE FUNCTION public.ring_users('client_id','locked_by','@board');
CREATE TRIGGER ring_task_messages AFTER INSERT ON public.task_messages FOR EACH ROW EXECUTE FUNCTION public.ring_users('@task','@negotiation');
CREATE TRIGGER ring_direct_messages AFTER INSERT ON public.direct_messages FOR EACH ROW EXECUTE FUNCTION public.ring_users('member_id','@staff');
CREATE TRIGGER ring_worker_notifications AFTER INSERT ON public.worker_notifications FOR EACH ROW EXECUTE FUNCTION public.ring_users('worker_id');
CREATE TRIGGER ring_quote_notifications AFTER INSERT OR UPDATE OF body ON public.quote_notifications FOR EACH ROW EXECUTE FUNCTION public.ring_users('user_id');
CREATE TRIGGER ring_quote_messages AFTER INSERT ON public.quote_messages FOR EACH ROW EXECUTE FUNCTION public.ring_users('worker_id','@quote');
CREATE TRIGGER ring_quote_offers AFTER INSERT OR UPDATE ON public.quote_offers FOR EACH ROW EXECUTE FUNCTION public.ring_users('worker_id','@quote');
CREATE TRIGGER ring_quote_requests AFTER INSERT OR UPDATE ON public.quote_requests FOR EACH ROW EXECUTE FUNCTION public.ring_users('client_id','@board');
CREATE TRIGGER ring_task_negotiations AFTER INSERT OR UPDATE ON public.task_negotiations FOR EACH ROW EXECUTE FUNCTION public.ring_users('client_id','worker_id');
CREATE TRIGGER ring_task_agreements AFTER INSERT OR UPDATE ON public.task_agreements FOR EACH ROW EXECUTE FUNCTION public.ring_users('client_id','worker_id');
CREATE TRIGGER ring_task_reopen_requests AFTER INSERT OR UPDATE ON public.task_reopen_requests FOR EACH ROW EXECUTE FUNCTION public.ring_users('client_id','worker_id');
CREATE TRIGGER ring_task_reopen_offers AFTER INSERT ON public.task_reopen_offers FOR EACH ROW EXECUTE FUNCTION public.ring_users('client_id','worker_id');
CREATE TRIGGER ring_revision_rounds AFTER INSERT OR UPDATE ON public.revision_rounds FOR EACH ROW EXECUTE FUNCTION public.ring_users('client_id','worker_id');
CREATE TRIGGER ring_milestone_submissions AFTER INSERT ON public.milestone_submissions FOR EACH ROW EXECUTE FUNCTION public.ring_users('client_id','worker_id');
CREATE TRIGGER ring_milestone_reviews AFTER INSERT ON public.milestone_reviews FOR EACH ROW EXECUTE FUNCTION public.ring_users('client_id','worker_id');
CREATE TRIGGER ring_blueprint_milestones AFTER UPDATE ON public.blueprint_milestones FOR EACH ROW EXECUTE FUNCTION public.ring_users('client_id','worker_id');
CREATE TRIGGER ring_submissions AFTER INSERT ON public.submissions FOR EACH ROW EXECUTE FUNCTION public.ring_users('worker_id','@task');
CREATE TRIGGER ring_task_recordings AFTER INSERT ON public.task_recordings FOR EACH ROW EXECUTE FUNCTION public.ring_users('@task');
CREATE TRIGGER ring_scheduled_calls AFTER INSERT OR UPDATE ON public.scheduled_calls FOR EACH ROW EXECUTE FUNCTION public.ring_users('client_id','worker_id');
CREATE TRIGGER ring_task_budget_proposals AFTER INSERT OR UPDATE ON public.task_budget_proposals FOR EACH ROW EXECUTE FUNCTION public.ring_users('client_id','worker_id');
CREATE TRIGGER ring_task_extra_charges AFTER INSERT OR UPDATE ON public.task_extra_charges FOR EACH ROW EXECUTE FUNCTION public.ring_users('@task');

CREATE POLICY "Members hear only their own doorbell and the open-task bell" ON realtime.messages
FOR SELECT TO authenticated
USING (realtime.topic() = 'board' OR realtime.topic() = 'user:' || (SELECT auth.uid())::text);