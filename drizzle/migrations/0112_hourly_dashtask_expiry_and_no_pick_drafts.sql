ALTER TABLE public.client_task_drafts ADD COLUMN IF NOT EXISTS source_task_id uuid REFERENCES public.tasks(id);
ALTER TABLE public.client_task_drafts ADD CONSTRAINT client_task_drafts_source_task_id_key UNIQUE (source_task_id);
COMMENT ON COLUMN public.client_task_drafts.source_task_id IS 'The expired hourly Dashtask post this "No pick" draft was saved from; NULL for recurring drafts.';

-- One re-usable draft per expired hourly post. Hidden from the recurring-draft notifications (cleared_at) because it is listed under Client Tools > Drafts.
CREATE OR REPLACE FUNCTION public.save_no_pick_draft_internal(_task_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
BEGIN
  INSERT INTO public.client_task_drafts(client_id, source_task_id, configuration, read_at, cleared_at)
  SELECT t.client_id, t.id,
    jsonb_build_object('title',t.title,'description',t.description,'category',t.category,'pricing_type','hourly','fixed_price','',
      'hourly_rate',t.hourly_rate::text,'max_hours',t.max_hours::text,'deadline','','tags',to_jsonb(coalesce(t.tags,'{}'::text[])),'urgent',true),
    now(), now()
  FROM public.tasks t
  WHERE t.id=_task_id AND t.pricing_type='hourly' AND t.expired_at IS NOT NULL
  ON CONFLICT (source_task_id) DO NOTHING;
END $function$;
REVOKE ALL ON FUNCTION public.save_no_pick_draft_internal(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.save_no_pick_draft_internal(uuid) TO service_role;

-- Owner's rules (12 Dec 2026): a Dashtask post nobody took expires at the client's deadline; an hourly post has no
-- deadline, so it expires fast_task_window() (24 hours) after posting and is kept as a "No pick" draft.
CREATE OR REPLACE FUNCTION public.expire_dashtask_posts()
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE r record; n integer := 0;
BEGIN
  FOR r IN
    UPDATE public.tasks t
    SET status = 'taken_down'::public.task_status, active_negotiation_id = NULL,
        taken_down_at = now(), taken_down_reason = 'No show/No picks',
        expired_at = coalesce(t.deadline, t.created_at + public.fast_task_window())
    WHERE t.status = 'open'::public.task_status AND t.locked_by IS NULL
      AND public.task_is_urgent(t.urgent, t.deadline, t.created_at)
      AND ((t.deadline IS NOT NULL AND t.deadline <= now())
        OR (t.deadline IS NULL AND t.pricing_type = 'hourly' AND t.created_at + public.fast_task_window() <= now()))
    RETURNING t.id, t.pricing_type
  LOOP
    n := n + 1;
    IF r.pricing_type = 'hourly' THEN PERFORM public.save_no_pick_draft_internal(r.id); END IF;
  END LOOP;
  RETURN n;
END $function$;

CREATE OR REPLACE FUNCTION public.client_tools_summary()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$ DECLARE u uuid:=public.require_client_tools(false); BEGIN RETURN jsonb_build_object('templates',(SELECT count(*) FROM public.task_templates WHERE client_id=u),'schedules',(SELECT count(*) FROM public.recurring_task_schedules WHERE client_id=u AND status='active'),'preferred',(SELECT count(*) FROM public.favorite_workers WHERE client_id=u),'activity',(SELECT count(*) FROM public.task_events e JOIN public.tasks t ON t.id=e.task_id WHERE t.client_id=u AND e.created_at>=now()-interval '7 days'),'drafts',(SELECT count(*) FROM public.client_task_drafts WHERE client_id=u AND status='draft' AND source_task_id IS NULL),'no_picks',(SELECT count(*) FROM public.client_task_drafts WHERE client_id=u AND status='draft' AND source_task_id IS NOT NULL)); END $function$;

SELECT public.expire_dashtask_posts();
SELECT public.save_no_pick_draft_internal(id) FROM public.tasks WHERE expired_at IS NOT NULL AND pricing_type='hourly';