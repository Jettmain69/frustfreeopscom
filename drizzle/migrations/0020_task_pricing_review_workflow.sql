ALTER TABLE public.tasks ADD COLUMN min_price numeric, ADD COLUMN max_price numeric, ADD COLUMN approved_price numeric, ADD COLUMN pricing_review_comment text, ADD COLUMN pricing_reviewed_by uuid, ADD COLUMN pricing_reviewed_at timestamptz;
ALTER TABLE public.tasks ALTER COLUMN price SET DEFAULT 1;
UPDATE public.tasks SET approved_price=price;
ALTER TABLE public.tasks ADD CONSTRAINT tasks_budget_range CHECK ((min_price IS NULL AND max_price IS NULL) OR (min_price IS NOT NULL AND max_price IS NOT NULL AND min_price::text NOT IN ('NaN','Infinity','-Infinity') AND max_price::text NOT IN ('NaN','Infinity','-Infinity') AND min_price > 0 AND min_price < max_price AND min_price=round(min_price,2) AND max_price=round(max_price,2)));
ALTER TABLE public.tasks ADD CONSTRAINT tasks_approved_budget CHECK (min_price IS NULL OR approved_price IS NULL OR (approved_price BETWEEN min_price AND max_price AND approved_price=round(approved_price,2) AND approved_price::text NOT IN ('NaN','Infinity','-Infinity')));
CREATE INDEX tasks_pricing_queue_idx ON public.tasks(status,created_at);
DROP POLICY "Clients can create their own open tasks" ON public.tasks;
REVOKE INSERT ON public.tasks FROM authenticated;
CREATE OR REPLACE FUNCTION public.submit_task_for_pricing(_title text,_description text,_category text,_min_price numeric,_max_price numeric,_deadline timestamptz,_task_id uuid DEFAULT NULL) RETURNS public.tasks LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE result public.tasks;
BEGIN
 IF (select auth.uid()) IS NULL OR NOT EXISTS(SELECT 1 FROM public.user_roles WHERE user_id=(select auth.uid()) AND role='client') THEN RAISE EXCEPTION 'Clients only'; END IF;
 IF _min_price IS NULL OR _max_price IS NULL OR _min_price::text IN ('NaN','Infinity','-Infinity') OR _max_price::text IN ('NaN','Infinity','-Infinity') OR _min_price <= 0 OR _min_price >= _max_price OR _min_price<>round(_min_price,2) OR _max_price<>round(_max_price,2) THEN RAISE EXCEPTION 'Enter positive USD amounts with minimum less than maximum and no more than two decimals'; END IF;
 IF _deadline IS NULL OR _title IS NULL OR _description IS NULL OR _category IS NULL THEN RAISE EXCEPTION 'Complete all task details'; END IF;
 IF _task_id IS NULL THEN
 INSERT INTO public.tasks(client_id,title,description,category,min_price,max_price,price,status,deadline) VALUES((select auth.uid()),btrim(_title),btrim(_description),_category,_min_price,_max_price,1,'pending_price_review',_deadline) RETURNING * INTO result;
 ELSE
 UPDATE public.tasks SET title=btrim(_title),description=btrim(_description),category=_category,min_price=_min_price,max_price=_max_price,approved_price=NULL,price=1,status='pending_price_review',deadline=_deadline,pricing_review_comment=NULL,pricing_reviewed_by=NULL,pricing_reviewed_at=NULL WHERE id=_task_id AND client_id=(select auth.uid()) AND status='needs_client_revision' RETURNING * INTO result;
 IF NOT FOUND THEN RAISE EXCEPTION 'Only your returned tasks can be edited and resubmitted'; END IF;
 END IF;
 RETURN result;
END; $$;
CREATE OR REPLACE FUNCTION public.admin_review_task_pricing(_task_id uuid,_action text,_approved_price numeric DEFAULT NULL,_comment text DEFAULT NULL) RETURNS public.tasks LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE t public.tasks; result public.tasks; note text := NULLIF(btrim(_comment),'');
BEGIN
 IF (select auth.uid()) IS NULL OR NOT (select public.is_admin()) THEN RAISE EXCEPTION 'Admins only'; END IF;
 SELECT * INTO t FROM public.tasks WHERE id=_task_id FOR UPDATE;
 IF NOT FOUND OR t.status<>'pending_price_review' THEN RAISE EXCEPTION 'This task is no longer awaiting pricing review'; END IF;
 IF _action NOT IN ('approve','revision','decline') OR _action IS NULL THEN RAISE EXCEPTION 'Choose approve, revision or decline'; END IF;
 IF length(note)>2000 THEN RAISE EXCEPTION 'Comment must be at most 2000 characters'; END IF;
 IF _action IN ('revision','decline') AND note IS NULL THEN RAISE EXCEPTION 'A comment or reason is required'; END IF;
 IF _action='approve' AND (_approved_price IS NULL OR _approved_price::text IN ('NaN','Infinity','-Infinity') OR _approved_price<t.min_price OR _approved_price>t.max_price OR _approved_price<>round(_approved_price,2)) THEN RAISE EXCEPTION 'Approved price must be within the budget range with no more than two decimals'; END IF;
 UPDATE public.tasks SET status=CASE _action WHEN 'approve' THEN 'open'::public.task_status WHEN 'revision' THEN 'needs_client_revision'::public.task_status ELSE 'declined'::public.task_status END,approved_price=CASE WHEN _action='approve' THEN _approved_price ELSE NULL END,price=CASE WHEN _action='approve' THEN _approved_price ELSE price END,pricing_review_comment=note,pricing_reviewed_by=(select auth.uid()),pricing_reviewed_at=now() WHERE id=t.id RETURNING * INTO result;
 RETURN result;
END; $$;
REVOKE ALL ON FUNCTION public.submit_task_for_pricing(text,text,text,numeric,numeric,timestamptz,uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.submit_task_for_pricing(text,text,text,numeric,numeric,timestamptz,uuid) TO authenticated,service_role;
REVOKE ALL ON FUNCTION public.admin_review_task_pricing(uuid,text,numeric,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.admin_review_task_pricing(uuid,text,numeric,text) TO authenticated,service_role;
COMMENT ON COLUMN public.tasks.price IS 'Execution price mirrored from approved_price for existing locking, earnings and dispute functions; pending range submissions use a non-display placeholder.';