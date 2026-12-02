ALTER TABLE public.profiles ADD COLUMN avatar_url text;
ALTER TABLE public.task_negotiations ADD COLUMN accept_on_payment boolean NOT NULL DEFAULT false;
COMMENT ON COLUMN public.profiles.avatar_url IS 'Path of the member''s picture in the private profile-avatars bucket; written only by set_profile_avatar.';
COMMENT ON COLUMN public.task_negotiations.accept_on_payment IS 'Client accepted this worker on an unpaid task; the worker is assigned when payment is confirmed.';

CREATE POLICY "Members upload their own profile picture" ON storage.objects FOR INSERT TO authenticated
 WITH CHECK (bucket_id='profile-avatars' AND (storage.foldername(name))[1]=((select auth.uid()))::text);
CREATE POLICY "Signed-in members view profile pictures" ON storage.objects FOR SELECT TO authenticated
 USING (bucket_id='profile-avatars');
CREATE POLICY "Members remove their own profile picture" ON storage.objects FOR DELETE TO authenticated
 USING (bucket_id='profile-avatars' AND (storage.foldername(name))[1]=((select auth.uid()))::text);

CREATE OR REPLACE FUNCTION public.set_profile_avatar(_path text)
 RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path TO ''
AS $function$
DECLARE uid uuid := (select auth.uid()); p text := NULLIF(btrim(coalesce(_path,'')),'');
BEGIN
 IF uid IS NULL THEN RAISE EXCEPTION 'Sign in first'; END IF;
 IF p IS NOT NULL AND p !~ ('^'||uid::text||'/avatar-[0-9]{1,20}[.](png|jpg|webp)$') THEN RAISE EXCEPTION 'Upload a PNG, JPG or WebP picture from your own profile'; END IF;
 UPDATE public.profiles SET avatar_url=p WHERE user_id=uid;
 RETURN p;
END $function$;
REVOKE EXECUTE ON FUNCTION public.set_profile_avatar(text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.set_profile_avatar(text) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.submit_task_for_pricing(_title text, _description text, _category text, _min_price numeric, _max_price numeric, _deadline timestamp with time zone, _task_id uuid DEFAULT NULL::uuid)
 RETURNS tasks LANGUAGE plpgsql SECURITY DEFINER SET search_path TO ''
AS $function$
-- Standard tasks go live immediately: no admin pricing review. Price and fees are fixed here; payment is still required before work starts.
DECLARE result public.tasks;
BEGIN
 PERFORM 1 FROM public.profiles WHERE user_id=(select auth.uid()) FOR UPDATE;
 IF NOT EXISTS(SELECT 1 FROM public.profiles WHERE user_id=(select auth.uid()) AND length(btrim(coalesce(business_name,''))) BETWEEN 2 AND 120 AND length(btrim(coalesce(typical_needs,''))) BETWEEN 3 AND 1000) THEN RAISE EXCEPTION 'Complete profile setup before posting a task'; END IF;
 IF (select auth.uid()) IS NULL OR NOT EXISTS(SELECT 1 FROM public.user_roles WHERE user_id=(select auth.uid()) AND role='client') THEN RAISE EXCEPTION 'Clients only'; END IF;
 IF _min_price IS NULL OR _max_price IS NULL OR _min_price::text IN ('NaN','Infinity','-Infinity') OR _min_price <= 0 OR _min_price <> _max_price OR _min_price >= 400 OR _min_price<>round(_min_price,2) THEN RAISE EXCEPTION 'Enter one fixed USD price under $400 with no more than two decimals'; END IF;
 IF _deadline IS NULL OR _title IS NULL OR _description IS NULL OR _category IS NULL THEN RAISE EXCEPTION 'Complete all task details'; END IF;
 IF _deadline<=now() THEN RAISE EXCEPTION 'Choose a future deadline'; END IF;
 IF _task_id IS NULL THEN
 INSERT INTO public.tasks(client_id,title,description,category,min_price,max_price,price,approved_price,platform_fee,protection_fee,status,deadline) VALUES((select auth.uid()),btrim(_title),btrim(_description),_category,_min_price,_max_price,_min_price,_min_price,public.task_marketplace_fee(_min_price),0,'open',_deadline) RETURNING * INTO result;
 ELSE
 UPDATE public.tasks SET title=btrim(_title),description=btrim(_description),category=_category,min_price=_min_price,max_price=_max_price,approved_price=_min_price,price=_min_price,platform_fee=public.task_marketplace_fee(_min_price),protection_fee=0,status='open',deadline=_deadline,pricing_review_comment=NULL,pricing_reviewed_by=NULL,pricing_reviewed_at=NULL WHERE id=_task_id AND client_id=(select auth.uid()) AND status='needs_client_revision' RETURNING * INTO result;
 IF NOT FOUND THEN RAISE EXCEPTION 'Only your returned tasks can be edited and resubmitted'; END IF;
 END IF;
 RETURN result;
END; $function$;

CREATE OR REPLACE FUNCTION public.start_task_negotiation(_task_id uuid)
 RETURNS task_negotiations LANGUAGE plpgsql SECURITY DEFINER SET search_path TO ''
AS $function$
-- Every client (Free and Pro) reviews the interested worker and accepts or declines; nothing is assigned automatically.
DECLARE t public.tasks; n public.task_negotiations; uid uuid := (select auth.uid());
BEGIN
 IF uid IS NULL OR NOT EXISTS(SELECT 1 FROM public.user_roles WHERE user_id=uid AND role='worker') THEN RAISE EXCEPTION 'Only workers can express interest'; END IF;
 IF NOT public.worker_payout_verified(uid) THEN RAISE EXCEPTION 'Complete automated payout verification to start taking tasks.'; END IF;
 PERFORM public.release_expired_locks();
 SELECT * INTO t FROM public.tasks WHERE id=_task_id FOR UPDATE;
 IF NOT FOUND OR t.status<>'open' OR t.active_negotiation_id IS NOT NULL THEN RAISE EXCEPTION 'This task is already taken or unavailable'; END IF;
 IF t.client_id=uid THEN RAISE EXCEPTION 'You cannot take your own task'; END IF;
 IF t.deadline IS NOT NULL AND t.deadline<=now() THEN RAISE EXCEPTION 'The task deadline has passed'; END IF;
 IF EXISTS(SELECT 1 FROM public.task_negotiations WHERE task_id=_task_id AND worker_id=uid AND status='declined') THEN RAISE EXCEPTION 'The client has declined your interest in this task'; END IF;
 INSERT INTO public.task_negotiations(task_id,worker_id,client_id) VALUES(t.id,uid,t.client_id) RETURNING * INTO n;
 UPDATE public.tasks SET active_negotiation_id=n.id WHERE id=t.id;
 INSERT INTO public.worker_notifications(worker_id,task_id,kind,title,body) VALUES(t.client_id,t.id,'worker_interested',t.title,'A worker is interested. Review their profile, then accept or decline them from your dashboard.')
 ON CONFLICT(worker_id,task_id,kind) DO UPDATE SET read_at=NULL, created_at=now(), body=EXCLUDED.body;
 RETURN n;
END; $function$;

CREATE OR REPLACE FUNCTION public.decide_task_negotiation(_negotiation_id uuid, _accept boolean)
 RETURNS tasks LANGUAGE plpgsql SECURITY DEFINER SET search_path TO ''
AS $function$
DECLARE t public.tasks; n public.task_negotiations;
BEGIN
 SELECT t0.* INTO t FROM public.tasks t0 JOIN public.task_negotiations n0 ON n0.task_id=t0.id WHERE n0.id=_negotiation_id FOR UPDATE OF t0;
 IF NOT FOUND OR (select auth.uid()) IS NULL OR t.client_id<>(select auth.uid()) OR NOT EXISTS(SELECT 1 FROM public.user_roles WHERE user_id=(select auth.uid()) AND role='client') THEN RAISE EXCEPTION 'Only the task client can decide'; END IF;
 SELECT * INTO n FROM public.task_negotiations WHERE id=_negotiation_id FOR UPDATE;
 IF n.status<>'active' OR t.active_negotiation_id IS DISTINCT FROM n.id OR t.status<>'open' THEN RAISE EXCEPTION 'This request is no longer active'; END IF;
 IF _accept IS NULL THEN RAISE EXCEPTION 'Choose accept or decline'; END IF;
 IF _accept THEN
  IF NOT EXISTS(SELECT 1 FROM public.user_roles r WHERE r.user_id=n.worker_id AND r.role='worker') OR NOT public.worker_payout_verified(n.worker_id) THEN RAISE EXCEPTION 'Worker identity verification is required'; END IF;
  IF t.deadline IS NOT NULL AND t.deadline<=now() THEN RAISE EXCEPTION 'The task deadline has passed; decline this worker'; END IF;
  -- Unpaid task: remember the client's choice; confirm_task_payment_internal assigns the worker once payment is confirmed.
  IF t.paid_at IS NULL OR t.payment_reference IS NULL THEN
   UPDATE public.task_negotiations SET accept_on_payment=true WHERE id=n.id;
   RETURN t;
  END IF;
 END IF;
 UPDATE public.task_negotiations SET status=CASE WHEN _accept THEN 'accepted' ELSE 'declined' END,decided_at=now(),accept_on_payment=false WHERE id=n.id;
 IF _accept THEN PERFORM public.lock_task_to_worker_internal(t.id, n.worker_id);
 ELSE UPDATE public.tasks SET active_negotiation_id=NULL WHERE id=t.id; END IF;
 SELECT * INTO t FROM public.tasks WHERE id=t.id;
 RETURN t;
END; $function$;

CREATE OR REPLACE FUNCTION public.confirm_task_payment_internal(_task_id uuid, _amount numeric, _reference text, _actor uuid)
 RETURNS tasks LANGUAGE plpgsql SECURITY DEFINER SET search_path TO ''
AS $function$
DECLARE t public.tasks; result public.tasks; c public.scheduled_calls; n public.task_negotiations;
BEGIN
 IF _actor IS NULL AND (_amount IS NULL OR _amount::text IN ('NaN','Infinity','-Infinity') OR _amount<=0 OR _reference IS NULL OR _reference !~ '^whop:pay_[A-Za-z0-9]+$') THEN RAISE EXCEPTION 'Valid Whop funding confirmation is required'; END IF;
 SELECT * INTO t FROM public.tasks WHERE id=_task_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Task not found'; END IF;
 IF t.status NOT IN ('payment_due','price_finalized') AND NOT (t.status='open' AND t.paid_at IS NULL AND t.approved_price IS NOT NULL) THEN
   IF t.paid_at IS NOT NULL THEN RETURN t; END IF;
   RAISE EXCEPTION 'This task is not awaiting payment';
 END IF;
 IF _amount IS NOT NULL AND _amount < t.approved_price + coalesce(t.platform_fee,0) + coalesce(t.protection_fee,0) THEN RAISE EXCEPTION 'Paid amount is less than the amount owed'; END IF;
 UPDATE public.tasks SET status='open', paid_at=now(), payment_reference=_reference, payment_confirmed_by=_actor WHERE id=t.id RETURNING * INTO result;
 SELECT * INTO c FROM public.scheduled_calls WHERE task_id=t.id AND status='completed' ORDER BY created_at DESC LIMIT 1;
 IF FOUND THEN
   PERFORM public.create_task_agreement_internal(t.id, c.worker_id, 'scheduled');
   SELECT * INTO result FROM public.tasks WHERE id=t.id;
 ELSIF result.active_negotiation_id IS NOT NULL THEN
   -- The client already accepted this worker while the task was unpaid: assign them now.
   SELECT * INTO n FROM public.task_negotiations WHERE id=result.active_negotiation_id AND status='active' AND accept_on_payment FOR UPDATE;
   IF FOUND AND public.worker_payout_verified(n.worker_id) AND (result.deadline IS NULL OR result.deadline>now()) THEN
     UPDATE public.task_negotiations SET status='accepted', decided_at=now(), accept_on_payment=false WHERE id=n.id;
     result := public.lock_task_to_worker_internal(result.id, n.worker_id);
   END IF;
 END IF;
 RETURN result;
END $function$;

CREATE OR REPLACE FUNCTION public.select_rated_worker(_task_id uuid, _worker_id uuid)
 RETURNS tasks LANGUAGE plpgsql SECURITY DEFINER SET search_path TO ''
AS $function$
DECLARE t public.tasks;
BEGIN
 IF (select auth.uid()) IS NULL OR public.current_plan()<>'pro' OR NOT EXISTS(SELECT 1 FROM public.user_roles WHERE user_id=(select auth.uid()) AND role='client') THEN RAISE EXCEPTION 'Pro clients only'; END IF;
 SELECT * INTO t FROM public.tasks WHERE id=_task_id FOR UPDATE;
 IF NOT FOUND OR t.client_id<>(select auth.uid()) THEN RAISE EXCEPTION 'Select one of your own tasks'; END IF;
 IF t.status<>'open' OR t.approved_price IS NULL OR t.locked_by IS NOT NULL OR t.active_negotiation_id IS NOT NULL THEN RAISE EXCEPTION 'Task is not available for direct selection'; END IF;
 IF t.paid_at IS NULL OR t.payment_reference IS NULL THEN RAISE EXCEPTION 'Pay for this task before selecting a worker directly'; END IF;
 IF t.deadline IS NOT NULL AND t.deadline<=now() THEN RAISE EXCEPTION 'The task deadline has passed'; END IF;
 IF _worker_id=t.client_id OR NOT EXISTS(SELECT 1 FROM public.profiles p JOIN public.user_roles r ON r.user_id=p.user_id WHERE p.user_id=_worker_id AND r.role='worker' AND public.worker_payout_verified(p.user_id)) THEN RAISE EXCEPTION 'Select an identity-verified worker'; END IF;
 UPDATE public.tasks SET premium_selected_worker_id=_worker_id WHERE id=t.id;
 PERFORM public.create_task_agreement_internal(t.id, _worker_id, 'rated_selection');
 SELECT * INTO t FROM public.tasks WHERE id=t.id;
 RETURN t;
END $function$;

CREATE OR REPLACE FUNCTION public.client_cancel_task(_task_id uuid)
 RETURNS tasks LANGUAGE plpgsql SECURITY DEFINER SET search_path TO ''
AS $function$ DECLARE t public.tasks; base numeric; fee numeric; payment text; BEGIN
 SELECT * INTO t FROM public.tasks WHERE id=_task_id FOR UPDATE;
 IF NOT FOUND OR t.client_id IS DISTINCT FROM (select auth.uid()) THEN RAISE EXCEPTION 'Task not found'; END IF;
 IF t.status='cancelled' AND EXISTS(SELECT 1 FROM public.task_refunds WHERE task_id=t.id) THEN RETURN t; END IF;
 -- A live task nobody has paid for or been assigned to is withdrawn at no charge; there is nothing to refund.
 IF t.paid_at IS NULL AND t.status='open' AND t.locked_by IS NULL THEN
  UPDATE public.task_negotiations SET status='declined',decided_at=now(),accept_on_payment=false WHERE task_id=t.id AND status='active';
  UPDATE public.tasks SET status='cancelled',cancelled_at=now(),active_negotiation_id=NULL,cancellation_fee=0,refund_amount=0 WHERE id=t.id RETURNING * INTO t;
  RETURN t;
 END IF;
 IF t.paid_at IS NULL THEN RAISE EXCEPTION 'Task must be funded'; END IF;
 IF NOT ((t.status='open' AND t.locked_by IS NULL AND t.active_negotiation_id IS NULL) OR (t.status='locked' AND t.project_protection)) THEN RAISE EXCEPTION 'This task is not eligible for cancellation'; END IF;
 payment:=substring(t.payment_reference FROM '^whop:(pay_[A-Za-z0-9]+)$');
 IF payment IS NULL THEN RAISE EXCEPTION 'A confirmed Whop payment reference is required for an automatic refund'; END IF;
 base:=coalesce(t.finalized_price,t.approved_price,t.price); fee:=CASE WHEN t.project_protection THEN 0 ELSE round(base*0.05,2) END;
 INSERT INTO public.task_refunds(task_id,client_id,payment_id,amount) VALUES(t.id,t.client_id,payment,base-fee);
 UPDATE public.tasks SET status='cancelled',cancelled_at=now(),cancellation_fee=fee,refund_amount=base-fee,refund_status='pending',lock_expires_at=NULL WHERE id=t.id RETURNING * INTO t;
 IF t.locked_by IS NOT NULL THEN INSERT INTO public.worker_notifications(worker_id,task_id,kind,title,body) VALUES(t.locked_by,t.id,'task_cancelled',t.title,'The client cancelled this protected task. Stop work; the refund is being processed.') ON CONFLICT(worker_id,task_id,kind) DO NOTHING; END IF;
 RETURN t; END $function$;

CREATE OR REPLACE FUNCTION public.negotiation_conversations()
 RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO ''
AS $function$
BEGIN
 IF (select auth.uid()) IS NULL THEN RAISE EXCEPTION 'Sign in first'; END IF;
 RETURN COALESCE((SELECT jsonb_agg(to_jsonb(n)||jsonb_build_object('title',t.title,'description',t.description,'deadline',t.deadline,'price',t.price,'task_status',t.status,'locked_by',t.locked_by,'worker_name',p.name,'worker_avatar_url',p.avatar_url,'paid',(t.paid_at IS NOT NULL AND t.payment_reference IS NOT NULL),'amount_owed',coalesce(t.approved_price,t.price)+coalesce(t.platform_fee,0)+coalesce(t.protection_fee,0)) ORDER BY n.started_at DESC) FROM public.task_negotiations n JOIN public.tasks t ON t.id=n.task_id JOIN public.profiles p ON p.user_id=n.worker_id WHERE n.worker_id=(select auth.uid()) OR n.client_id=(select auth.uid())),'[]'::jsonb);
END; $function$;

CREATE OR REPLACE FUNCTION public.worker_public_profile(_worker_id uuid)
 RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO ''
AS $function$ DECLARE result jsonb; BEGIN IF (select auth.uid()) IS NULL THEN RAISE EXCEPTION 'Sign in required'; END IF; SELECT jsonb_build_object('user_id',p.user_id,'name',p.name,'avatar_url',p.avatar_url,'rating_avg',public.public_worker_rating(p.user_id),'last_seen_at',p.last_seen_at,'verified',public.worker_payout_verified(p.user_id),'joined_at',p.created_at,'bio',p.bio,'portfolio_url',p.portfolio_url,'years_experience',p.years_experience,'work_categories',p.work_categories,'skills',p.skills,'rehire_percent',(SELECT CASE WHEN count(*)>=5 AND count(r.would_rehire)>0 THEN round(100.0*count(*) FILTER(WHERE r.would_rehire)/count(r.would_rehire)) ELSE NULL END FROM public.ratings r WHERE r.ratee_id=p.user_id AND public.rating_is_visible(r.status,r.created_at)), 'history',coalesce((SELECT jsonb_agg(h ORDER BY h.started_at DESC) FROM (SELECT t.id,t.title,t.category,coalesce(t.approved_price,t.price) AS price,CASE WHEN t.locked_by=p.user_id THEN t.status::text ELSE 'released' END AS status,min(ta.locked_at) AS started_at,(SELECT r.factor_average FROM public.ratings r WHERE r.task_id=t.id AND r.ratee_id=p.user_id AND public.rating_is_visible(r.status,r.created_at) ORDER BY r.created_at DESC LIMIT 1) AS score,(SELECT r.comment FROM public.ratings r WHERE r.task_id=t.id AND r.ratee_id=p.user_id AND public.rating_is_visible(r.status,r.created_at) ORDER BY r.created_at DESC LIMIT 1) AS comment FROM public.task_assignments ta JOIN public.tasks t ON t.id=ta.task_id WHERE ta.worker_id=p.user_id GROUP BY t.id) h),'[]')) INTO result FROM public.profiles p JOIN public.user_roles ur ON ur.user_id=p.user_id AND ur.role='worker' WHERE p.user_id=_worker_id; IF result IS NULL THEN RAISE EXCEPTION 'Worker not found'; END IF; RETURN result; END $function$;