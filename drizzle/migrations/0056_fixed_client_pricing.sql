ALTER TABLE public.tasks DROP CONSTRAINT tasks_budget_range;
ALTER TABLE public.tasks ADD CONSTRAINT tasks_budget_range CHECK (((min_price IS NULL) AND (max_price IS NULL)) OR ((min_price IS NOT NULL) AND (max_price IS NOT NULL) AND (min_price::text <> ALL (ARRAY['NaN','Infinity','-Infinity'])) AND (max_price::text <> ALL (ARRAY['NaN','Infinity','-Infinity'])) AND (min_price > 0) AND (min_price <= max_price) AND (min_price = round(min_price,2)) AND (max_price = round(max_price,2))));

CREATE OR REPLACE FUNCTION public.submit_task_for_pricing(_title text, _description text, _category text, _min_price numeric, _max_price numeric, _deadline timestamp with time zone, _task_id uuid DEFAULT NULL::uuid)
 RETURNS tasks LANGUAGE plpgsql SECURITY DEFINER SET search_path TO ''
AS $function$
DECLARE result public.tasks;
BEGIN
 PERFORM 1 FROM public.profiles WHERE user_id=(select auth.uid()) FOR UPDATE;
 IF public.current_plan()='free' AND (public.client_plan_usage()->>'active_count')::integer >= (public.plan_config()->>'client_monthly_limit')::integer THEN RAISE EXCEPTION 'Free plan active-task limit reached. Complete a task or upgrade to Pro.'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.profiles WHERE user_id=(select auth.uid()) AND length(btrim(coalesce(business_name,''))) BETWEEN 2 AND 120 AND length(btrim(coalesce(typical_needs,''))) BETWEEN 3 AND 1000) THEN RAISE EXCEPTION 'Complete profile setup before posting a task'; END IF;
 IF (select auth.uid()) IS NULL OR NOT EXISTS(SELECT 1 FROM public.user_roles WHERE user_id=(select auth.uid()) AND role='client') THEN RAISE EXCEPTION 'Clients only'; END IF;
 IF _min_price IS NULL OR _max_price IS NULL OR _min_price::text IN ('NaN','Infinity','-Infinity') OR _min_price <= 0 OR _min_price <> _max_price OR _min_price >= 400 OR _min_price<>round(_min_price,2) THEN RAISE EXCEPTION 'Enter one fixed USD price under $400 with no more than two decimals'; END IF;
 IF _deadline IS NULL OR _title IS NULL OR _description IS NULL OR _category IS NULL THEN RAISE EXCEPTION 'Complete all task details'; END IF;
 IF _task_id IS NULL THEN
 INSERT INTO public.tasks(client_id,title,description,category,min_price,max_price,price,status,deadline) VALUES((select auth.uid()),btrim(_title),btrim(_description),_category,_min_price,_max_price,_min_price,'pending_price_review',_deadline) RETURNING * INTO result;
 ELSE
 UPDATE public.tasks SET title=btrim(_title),description=btrim(_description),category=_category,min_price=_min_price,max_price=_max_price,approved_price=NULL,price=_min_price,status='pending_price_review',deadline=_deadline,pricing_review_comment=NULL,pricing_reviewed_by=NULL,pricing_reviewed_at=NULL WHERE id=_task_id AND client_id=(select auth.uid()) AND status='needs_client_revision' RETURNING * INTO result;
 IF NOT FOUND THEN RAISE EXCEPTION 'Only your returned tasks can be edited and resubmitted'; END IF;
 END IF;
 RETURN result;
END; $function$;

CREATE OR REPLACE FUNCTION public.admin_review_task_pricing(_task_id uuid, _action text, _approved_price numeric DEFAULT NULL::numeric, _comment text DEFAULT NULL::text)
 RETURNS tasks LANGUAGE plpgsql SECURITY DEFINER SET search_path TO ''
AS $function$
-- _approved_price is ignored: admins approve or reject the client's own fixed price and cannot set one.
DECLARE t public.tasks; result public.tasks; note text := NULLIF(btrim(_comment),''); fixed numeric;
BEGIN
 IF (select auth.uid()) IS NULL OR NOT (select public.is_admin()) THEN RAISE EXCEPTION 'Admins only'; END IF;
 SELECT * INTO t FROM public.tasks WHERE id=_task_id FOR UPDATE;
 IF NOT FOUND OR t.status<>'pending_price_review' THEN RAISE EXCEPTION 'This task is no longer awaiting pricing review'; END IF;
 IF _action NOT IN ('approve','revision','decline') OR _action IS NULL THEN RAISE EXCEPTION 'Choose approve, revision or decline'; END IF;
 IF length(note)>2000 THEN RAISE EXCEPTION 'Comment must be at most 2000 characters'; END IF;
 IF _action IN ('revision','decline') AND note IS NULL THEN RAISE EXCEPTION 'A comment or reason is required'; END IF;
 fixed := t.min_price;
 IF _action='approve' AND (fixed IS NULL OR t.max_price IS DISTINCT FROM fixed) THEN RAISE EXCEPTION 'This task has no single fixed price. Request changes so the client sets one.'; END IF;
 UPDATE public.tasks SET status=CASE _action WHEN 'approve' THEN 'payment_due'::public.task_status WHEN 'revision' THEN 'needs_client_revision'::public.task_status ELSE 'declined'::public.task_status END,
  approved_price=CASE WHEN _action='approve' THEN fixed ELSE NULL END,
  platform_fee=CASE WHEN _action='approve' THEN public.task_marketplace_fee(fixed) ELSE NULL END,
  protection_fee=CASE WHEN _action='approve' THEN public.task_protection_fee(fixed,t.project_protection) ELSE NULL END,
  price=CASE WHEN _action='approve' THEN fixed ELSE price END,
  pricing_review_comment=note,pricing_reviewed_by=(select auth.uid()),pricing_reviewed_at=now() WHERE id=t.id RETURNING * INTO result;
 RETURN result;
END; $function$;