CREATE OR REPLACE FUNCTION public.my_track_record()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE uid uuid := (select auth.uid()); r public.app_role;
BEGIN
 IF uid IS NULL THEN RAISE EXCEPTION 'Sign in required'; END IF;
 SELECT role INTO r FROM public.user_roles WHERE user_id=uid LIMIT 1;
 IF r='worker' THEN
  RETURN jsonb_build_object('role','worker',
   'completed_count',(SELECT count(*) FROM public.tasks t WHERE t.locked_by=uid AND t.status IN ('approved','resolved')),
   'lifetime_earnings',coalesce((SELECT sum(e.amount) FROM public.earnings_ledger e WHERE e.worker_id=uid),0),
   'rating_avg',public.public_worker_rating(uid),
   'rating_count',(SELECT count(*) FROM public.ratings x WHERE x.ratee_id=uid AND public.rating_is_visible(x.status,x.created_at)),
   'factors',(SELECT jsonb_build_object('quality_of_work',round(avg(x.quality_of_work),2),'timely_delivery',round(avg(x.timely_delivery),2),'communication',round(avg(x.communication),2),'professionalism_reliability',round(avg(x.professionalism_reliability),2),'technical_competence',round(avg(x.technical_competence),2)) FROM public.ratings x WHERE x.ratee_id=uid AND public.rating_is_visible(x.status,x.created_at)),
   'recent',coalesce((SELECT jsonb_agg(h ORDER BY h.finished_at DESC NULLS LAST) FROM (SELECT t.id,t.title,t.category,coalesce(t.approved_price,t.price) AS price,(SELECT max(e.created_at) FROM public.earnings_ledger e WHERE e.task_id=t.id AND e.worker_id=uid) AS finished_at FROM public.tasks t WHERE t.locked_by=uid AND t.status IN ('approved','resolved') ORDER BY 5 DESC NULLS LAST LIMIT 5) h),'[]'::jsonb));
 END IF;
 RETURN jsonb_build_object('role','client',
  'posted_count',(SELECT count(*) FROM public.tasks t WHERE t.client_id=uid),
  'completed_count',(SELECT count(*) FROM public.tasks t WHERE t.client_id=uid AND t.status IN ('approved','resolved')),
  'total_spent',greatest(coalesce((SELECT sum(coalesce(t.approved_price,t.price)+coalesce(t.platform_fee,0)+coalesce(t.protection_fee,0)) FROM public.tasks t WHERE t.client_id=uid AND t.paid_at IS NOT NULL),0)
     - coalesce((SELECT sum(f.amount) FROM public.task_refunds f WHERE f.client_id=uid AND f.status='completed'),0),0),
  'recent',coalesce((SELECT jsonb_agg(h ORDER BY h.finished_at DESC NULLS LAST) FROM (SELECT t.id,t.title,t.category,coalesce(t.approved_price,t.price) AS price,coalesce((SELECT max(e.created_at) FROM public.earnings_ledger e WHERE e.task_id=t.id),t.paid_at) AS finished_at FROM public.tasks t WHERE t.client_id=uid AND t.status IN ('approved','resolved') ORDER BY 5 DESC NULLS LAST LIMIT 5) h),'[]'::jsonb));
END $function$;
REVOKE EXECUTE ON FUNCTION public.my_track_record() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.my_track_record() TO authenticated, service_role;