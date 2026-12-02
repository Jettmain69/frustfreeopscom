CREATE OR REPLACE FUNCTION public.open_task_board(_fast boolean DEFAULT false)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE uid uuid := (select auth.uid()); is_worker boolean;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Sign in required'; END IF;
  is_worker := public.active_role(uid)='worker';
  IF is_worker AND NOT public.worker_payout_verified(uid) THEN RAISE EXCEPTION 'Complete automated payout verification to start taking tasks.'; END IF;
  RETURN coalesce((SELECT jsonb_agg(jsonb_build_object(
      'id',t.id,'title',t.title,'description',t.description,'category',t.category,'tags',t.tags,
      'price',coalesce(t.approved_price,t.price),'deadline',t.deadline,'created_at',t.created_at,
      'client_name',coalesce(nullif(btrim(p.name),''),'Client'),'client_avatar_url',p.avatar_url,
      'is_funded',t.paid_at IS NOT NULL,
      'awaiting_decision',t.active_negotiation_id IS NOT NULL) ORDER BY t.created_at DESC, t.id)
    FROM public.tasks t
    LEFT JOIN public.profiles p ON p.user_id=t.client_id
    WHERE t.status='open' AND (t.deadline IS NULL OR t.deadline>now())
      AND (NOT is_worker OR t.client_id<>uid)
      AND (NOT _fast OR (t.deadline IS NOT NULL AND t.deadline - t.created_at <= public.fast_task_window()))), '[]'::jsonb);
END $function$;