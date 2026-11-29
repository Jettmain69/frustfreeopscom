ALTER TABLE public.tasks
  ADD COLUMN IF NOT EXISTS platform_fee numeric,
  ADD COLUMN IF NOT EXISTS paid_at timestamptz,
  ADD COLUMN IF NOT EXISTS payment_reference text,
  ADD COLUMN IF NOT EXISTS payment_confirmed_by uuid,
  ADD COLUMN IF NOT EXISTS taken_down_at timestamptz,
  ADD COLUMN IF NOT EXISTS taken_down_by uuid,
  ADD COLUMN IF NOT EXISTS taken_down_reason text;
CREATE UNIQUE INDEX IF NOT EXISTS tasks_payment_reference_key ON public.tasks(payment_reference) WHERE payment_reference IS NOT NULL;

CREATE OR REPLACE FUNCTION public.admin_review_task_pricing(_task_id uuid, _action text, _approved_price numeric DEFAULT NULL::numeric, _comment text DEFAULT NULL::text)
 RETURNS tasks LANGUAGE plpgsql SECURITY DEFINER SET search_path TO ''
AS $function$
DECLARE t public.tasks; result public.tasks; note text := NULLIF(btrim(_comment),'');
BEGIN
 IF (select auth.uid()) IS NULL OR NOT (select public.is_admin()) THEN RAISE EXCEPTION 'Admins only'; END IF;
 SELECT * INTO t FROM public.tasks WHERE id=_task_id FOR UPDATE;
 IF NOT FOUND OR t.status<>'pending_price_review' THEN RAISE EXCEPTION 'This task is no longer awaiting pricing review'; END IF;
 IF _action NOT IN ('approve','revision','decline') OR _action IS NULL THEN RAISE EXCEPTION 'Choose approve, revision or decline'; END IF;
 IF length(note)>2000 THEN RAISE EXCEPTION 'Comment must be at most 2000 characters'; END IF;
 IF _action IN ('revision','decline') AND note IS NULL THEN RAISE EXCEPTION 'A comment or reason is required'; END IF;
 IF _action='approve' AND (_approved_price IS NULL OR _approved_price::text IN ('NaN','Infinity','-Infinity') OR _approved_price<t.min_price OR _approved_price>t.max_price OR _approved_price<>round(_approved_price,2)) THEN RAISE EXCEPTION 'Approved price must be within the budget range with no more than two decimals'; END IF;
 UPDATE public.tasks SET status=CASE _action WHEN 'approve' THEN 'payment_due'::public.task_status WHEN 'revision' THEN 'needs_client_revision'::public.task_status ELSE 'declined'::public.task_status END,
  approved_price=CASE WHEN _action='approve' THEN _approved_price ELSE NULL END,
  platform_fee=CASE WHEN _action='approve' THEN public.task_marketplace_fee(_approved_price) ELSE NULL END,
  price=CASE WHEN _action='approve' THEN _approved_price ELSE price END,
  pricing_review_comment=note,pricing_reviewed_by=(select auth.uid()),pricing_reviewed_at=now() WHERE id=t.id RETURNING * INTO result;
 RETURN result;
END; $function$;

-- Shared confirmation: moves payment_due -> open exactly once.
CREATE OR REPLACE FUNCTION public.confirm_task_payment_internal(_task_id uuid, _amount numeric, _reference text, _actor uuid)
 RETURNS public.tasks LANGUAGE plpgsql SECURITY DEFINER SET search_path TO ''
AS $function$
DECLARE t public.tasks; result public.tasks;
BEGIN
 SELECT * INTO t FROM public.tasks WHERE id=_task_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Task not found'; END IF;
 IF t.status<>'payment_due' THEN
   IF t.paid_at IS NOT NULL THEN RETURN t; END IF;
   RAISE EXCEPTION 'This task is not awaiting payment';
 END IF;
 IF _amount IS NOT NULL AND _amount < t.approved_price + coalesce(t.platform_fee,0) THEN RAISE EXCEPTION 'Paid amount is less than the amount owed'; END IF;
 UPDATE public.tasks SET status='open', paid_at=now(), payment_reference=_reference, payment_confirmed_by=_actor WHERE id=t.id RETURNING * INTO result;
 RETURN result;
END $function$;
REVOKE ALL ON FUNCTION public.confirm_task_payment_internal(uuid,numeric,text,uuid) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.confirm_task_payment_internal(uuid,numeric,text,uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.admin_mark_task_paid(_task_id uuid, _note text DEFAULT NULL)
 RETURNS public.tasks LANGUAGE plpgsql SECURITY DEFINER SET search_path TO ''
AS $function$
BEGIN
 IF (select auth.uid()) IS NULL OR NOT public.is_admin() THEN RAISE EXCEPTION 'Admins only'; END IF;
 RETURN public.confirm_task_payment_internal(_task_id, NULL, 'manual:'||coalesce(NULLIF(left(btrim(_note),200),''), gen_random_uuid()::text), (select auth.uid()));
END $function$;
REVOKE ALL ON FUNCTION public.admin_mark_task_paid(uuid,text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.admin_mark_task_paid(uuid,text) TO authenticated;

-- Pro activation from verified Whop webhook only.
CREATE OR REPLACE FUNCTION public.confirm_pro_payment_internal(_user_id uuid, _active boolean)
 RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO ''
AS $function$
BEGIN
 UPDATE public.profiles SET plan=CASE WHEN _active THEN 'pro' ELSE 'free' END WHERE user_id=_user_id;
END $function$;
REVOKE ALL ON FUNCTION public.confirm_pro_payment_internal(uuid,boolean) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.confirm_pro_payment_internal(uuid,boolean) TO service_role;

CREATE OR REPLACE FUNCTION public.admin_take_down_task(_task_id uuid, _reason text)
 RETURNS public.tasks LANGUAGE plpgsql SECURITY DEFINER SET search_path TO ''
AS $function$
DECLARE t public.tasks; result public.tasks; note text := NULLIF(btrim(_reason),'');
BEGIN
 IF (select auth.uid()) IS NULL OR NOT public.is_admin() THEN RAISE EXCEPTION 'Admins only'; END IF;
 IF note IS NULL OR length(note)>2000 THEN RAISE EXCEPTION 'A reason (up to 2000 characters) is required'; END IF;
 SELECT * INTO t FROM public.tasks WHERE id=_task_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Task not found'; END IF;
 IF t.status::text NOT IN ('pending_price_review','needs_client_revision','payment_due','open') THEN RAISE EXCEPTION 'Only tasks not yet assigned to a worker can be taken down'; END IF;
 UPDATE public.task_negotiations SET status='declined', decided_at=now() WHERE task_id=t.id AND status='active';
 UPDATE public.tasks SET status='taken_down', active_negotiation_id=NULL, taken_down_at=now(), taken_down_by=(select auth.uid()), taken_down_reason=note WHERE id=t.id RETURNING * INTO result;
 RETURN result;
END $function$;
REVOKE ALL ON FUNCTION public.admin_take_down_task(uuid,text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.admin_take_down_task(uuid,text) TO authenticated;