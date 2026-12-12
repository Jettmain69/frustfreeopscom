ALTER TABLE public.tasks ADD COLUMN IF NOT EXISTS expired_at timestamptz;
COMMENT ON COLUMN public.tasks.expired_at IS 'Set when an unassigned Dashtask post was taken down automatically at its deadline (No show/No picks).';

-- Owner's rule (12 Dec 2026): an open Dashtask post nobody took is taken down once the client's deadline passes.
-- Rule-based and idempotent, so any signed-in member's dashboard load or the hourly sweep may run it.
CREATE OR REPLACE FUNCTION public.expire_dashtask_posts()
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE n integer;
BEGIN
  UPDATE public.tasks t
  SET status = 'taken_down'::public.task_status, active_negotiation_id = NULL,
      taken_down_at = now(), taken_down_reason = 'No show/No picks', expired_at = t.deadline
  WHERE t.status = 'open'::public.task_status AND t.locked_by IS NULL
    AND t.deadline IS NOT NULL AND t.deadline <= now()
    AND public.task_is_urgent(t.urgent, t.deadline, t.created_at);
  GET DIAGNOSTICS n = ROW_COUNT;
  RETURN n;
END $function$;
REVOKE ALL ON FUNCTION public.expire_dashtask_posts() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.expire_dashtask_posts() TO authenticated, service_role;

SELECT public.expire_dashtask_posts();