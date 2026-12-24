CREATE OR REPLACE FUNCTION public.post_hourly_task(_title text, _description text, _category text, _rate numeric, _max_hours numeric, _deadline timestamp with time zone, _tags text[] DEFAULT '{}'::text[], _urgent boolean DEFAULT false)
 RETURNS tasks
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE uid uuid := (select auth.uid()); t public.tasks; cap numeric;
BEGIN
 IF uid IS NULL OR NOT EXISTS(SELECT 1 FROM public.user_roles WHERE user_id=uid AND role='client') THEN RAISE EXCEPTION 'Clients only'; END IF;
 IF EXISTS(SELECT 1 FROM public.profiles WHERE user_id=uid AND access_revoked) THEN RAISE EXCEPTION 'This account''s access has been revoked. Contact support.'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.profiles WHERE user_id=uid AND payment_method_on_file) THEN RAISE EXCEPTION 'Authorize a payment method before posting an hourly task'; END IF;
 IF length(btrim(coalesce(_title,''))) NOT BETWEEN 1 AND 140 OR length(btrim(coalesce(_description,''))) NOT BETWEEN 1 AND 5000 OR length(btrim(coalesce(_category,''))) NOT BETWEEN 1 AND 60 THEN RAISE EXCEPTION 'Complete all task details'; END IF;
 IF _rate IS NULL OR _rate::text IN ('NaN','Infinity','-Infinity') OR _rate < 4 OR _rate <> round(_rate,2) THEN RAISE EXCEPTION 'Enter an hourly rate of at least $4 with no more than two decimals'; END IF;
 IF _max_hours IS NULL OR _max_hours::text IN ('NaN','Infinity','-Infinity') OR _max_hours < 0.25 OR _max_hours <> round(_max_hours,2) THEN RAISE EXCEPTION 'Enter the maximum hours (at least 0.25)'; END IF;
 cap := round(_rate*_max_hours,2);
 
 IF _deadline IS NULL OR _deadline::text IN ('infinity','-infinity') OR _deadline <= now() THEN RAISE EXCEPTION 'Choose a future deadline'; END IF;
 IF cardinality(coalesce(_tags,'{}'))>20 OR EXISTS(SELECT 1 FROM unnest(coalesce(_tags,'{}')) tag WHERE tag IS NULL OR length(btrim(tag)) NOT BETWEEN 1 AND 60) THEN RAISE EXCEPTION 'Use at most 20 tags, each 1 to 60 characters'; END IF;
 -- price holds the highest possible amount until the client approves the hours.
 INSERT INTO public.tasks(client_id,title,description,category,min_price,max_price,price,approved_price,platform_fee,protection_fee,status,deadline,tags,urgent,pricing_type,hourly_rate,max_hours)
 VALUES(uid,btrim(_title),btrim(_description),btrim(_category),cap,cap,cap,cap,public.task_marketplace_fee(cap),0,'open',_deadline,coalesce(_tags,'{}'),
        true,'hourly',_rate,_max_hours)
 RETURNING * INTO t;
 RETURN t;
END $function$;
CREATE OR REPLACE FUNCTION public.release_expired_locks()
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE n integer;
BEGIN
  UPDATE public.tasks t
  SET status = 'open'::public.task_status, locked_by = NULL, locked_at = NULL, lock_expires_at = NULL
  WHERE t.status = 'locked'::public.task_status AND t.pricing_type <> 'hourly'
    AND t.lock_expires_at IS NOT NULL AND t.lock_expires_at < now()
    AND NOT EXISTS (SELECT 1 FROM public.submissions s WHERE s.task_id = t.id);
  GET DIAGNOSTICS n = ROW_COUNT;
  RETURN n;
END; $function$;
CREATE OR REPLACE FUNCTION public.credit_approved_task_wallet()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE worker_fee numeric; client_fee numeric; net numeric;
BEGIN
 IF NEW.status <> 'approved'::public.task_status OR OLD.status = 'approved'::public.task_status THEN RETURN NEW; END IF;
 IF OLD.status <> 'submitted'::public.task_status OR NEW.locked_by IS NULL THEN RAISE EXCEPTION 'Only submitted work assigned to a worker can be approved'; END IF;
 IF NEW.pricing_type='hourly' AND EXISTS(SELECT FROM public.hourly_payments WHERE task_id=NEW.id) THEN RETURN NEW; END IF;
 worker_fee := public.task_marketplace_fee(NEW.price);
 client_fee := public.task_marketplace_fee(NEW.price);
 IF worker_fee > NEW.price THEN RAISE EXCEPTION 'The minimum worker fee is $1; task price must cover this fee'; END IF;
 net := NEW.price-worker_fee;
 IF NOT EXISTS(SELECT 1 FROM public.user_roles WHERE user_id=NEW.locked_by AND role='worker') THEN RAISE EXCEPTION 'The assigned account must be a worker'; END IF;
 UPDATE public.profiles SET wallet_balance=wallet_balance+net WHERE user_id=NEW.locked_by;
 IF NOT FOUND THEN RAISE EXCEPTION 'Worker profile not found'; END IF;
 INSERT INTO public.earnings_ledger(worker_id,task_id,amount,type,gross_amount,commission_amount,client_fee_amount,client_total_amount) VALUES(NEW.locked_by,NEW.id,net,'credit',NEW.price,worker_fee,client_fee,NEW.price+client_fee);
 RETURN NEW;
END; $function$;
CREATE OR REPLACE FUNCTION public.clean_task_configuration(_config jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 IMMUTABLE
 SET search_path TO ''
AS $function$
DECLARE c jsonb; price numeric; rate numeric; hours numeric; BEGIN
IF jsonb_typeof(_config) IS DISTINCT FROM 'object' THEN RAISE EXCEPTION 'Task configuration required'; END IF;
c := jsonb_build_object('title',btrim(_config->>'title'),'description',btrim(_config->>'description'),'category',_config->>'category','pricing_type',coalesce(_config->>'pricing_type','fixed'),'fixed_price',coalesce(_config->>'fixed_price',''),'hourly_rate',coalesce(_config->>'hourly_rate',''),'max_hours',coalesce(_config->>'max_hours',''),'deadline',coalesce(_config->>'deadline',''),'tags',coalesce(_config->'tags','[]'::jsonb),'urgent',coalesce((_config->>'urgent')::boolean,false));
IF length(coalesce(c->>'title','')) NOT BETWEEN 1 AND 140 OR length(coalesce(c->>'description','')) NOT BETWEEN 1 AND 5000 THEN RAISE EXCEPTION 'Enter a task title and description'; END IF;
IF c->>'category' NOT IN ('Data Entry','Social Media','Video Editing','Research','Design','Customer Support','Content','Web Development / Software','Other') OR c->>'category' IS NULL THEN RAISE EXCEPTION 'Choose a category'; END IF;
IF jsonb_typeof(c->'tags')<>'array' OR jsonb_array_length(c->'tags')>20 THEN RAISE EXCEPTION 'Use at most 20 skill tags'; END IF;
IF EXISTS(SELECT 1 FROM jsonb_array_elements(c->'tags') tag WHERE jsonb_typeof(tag)<>'string' OR length(btrim(tag #>> '{}')) NOT BETWEEN 1 AND 60) THEN RAISE EXCEPTION 'Invalid skill tag'; END IF;
IF c->>'pricing_type'='hourly' THEN
IF coalesce(c->>'hourly_rate','') !~ '^\d+(\.\d{1,2})?$' OR coalesce(c->>'max_hours','') !~ '^\d+(\.\d{1,2})?$' THEN RAISE EXCEPTION 'Enter hourly rate and maximum hours'; END IF;
rate := (c->>'hourly_rate')::numeric; hours := (c->>'max_hours')::numeric;
IF rate<4 OR hours<0.25 THEN RAISE EXCEPTION 'Hourly rate must be at least $4, maximum hours at least 0.25'; END IF;
c := c || jsonb_build_object('fixed_price','','urgent',true);
ELSIF c->>'pricing_type'='fixed' THEN
IF coalesce(c->>'fixed_price','') !~ '^\d+(\.\d{1,2})?$' THEN RAISE EXCEPTION 'Enter a fixed price'; END IF;
price := (c->>'fixed_price')::numeric; IF price<5 THEN RAISE EXCEPTION 'Fixed price must be at least $5'; END IF;
c := c || jsonb_build_object('hourly_rate','','max_hours','');
ELSE RAISE EXCEPTION 'Choose fixed or hourly pricing'; END IF;
RETURN c; END $function$;
CREATE OR REPLACE FUNCTION public.post_client_hourly_draft(_draft_id uuid, _configuration jsonb, _worker_id uuid DEFAULT NULL::uuid)
 RETURNS tasks
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE u uuid:=public.require_client_tools(); d public.client_task_drafts; t public.tasks; c jsonb:=public.clean_task_configuration(_configuration); BEGIN
SELECT * INTO d FROM public.client_task_drafts WHERE id=_draft_id AND client_id=u FOR UPDATE; IF NOT FOUND THEN RAISE EXCEPTION 'Draft not found'; END IF;
IF d.task_id IS NOT NULL THEN SELECT * INTO t FROM public.tasks WHERE id=d.task_id; RETURN t; END IF; IF d.status<>'draft' THEN RAISE EXCEPTION 'Draft already in review'; END IF;
IF d.schedule_id IS NOT NULL AND EXISTS(SELECT 1 FROM public.recurring_task_schedules s WHERE s.id=d.schedule_id AND s.status IN ('paused','cancelled')) THEN RAISE EXCEPTION 'Resume the schedule before publishing a posting.'; END IF;
 IF c->>'pricing_type'<>'hourly' THEN RAISE EXCEPTION 'Hourly draft required'; END IF;
t:=public.post_hourly_task(c->>'title',c->>'description',c->>'category',(c->>'hourly_rate')::numeric,(c->>'max_hours')::numeric,nullif(c->>'deadline','')::timestamptz,ARRAY(SELECT jsonb_array_elements_text(c->'tags')),true);
IF _worker_id IS NOT NULL THEN PERFORM public.set_task_preferred_worker(NULL,t.id,_worker_id); END IF;
UPDATE public.client_task_drafts SET configuration=c,task_id=t.id,status='published',read_at=now() WHERE id=d.id; RETURN t; END $function$;
CREATE OR REPLACE FUNCTION public.admin_resolve_dispute(_task_id uuid, _action text, _worker_amount numeric DEFAULT NULL::numeric, _client_amount numeric DEFAULT NULL::numeric, _note text DEFAULT NULL::text)
 RETURNS dispute_resolutions
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE t public.tasks; w numeric; c numeric; result public.dispute_resolutions;
BEGIN
 IF (select auth.uid()) IS NULL OR NOT (select public.is_admin()) THEN RAISE EXCEPTION 'Admins only'; END IF;
 SELECT * INTO t FROM public.tasks WHERE id = _task_id FOR UPDATE;
 IF NOT FOUND OR t.status <> 'disputed'::public.task_status THEN RAISE EXCEPTION 'This task is not an unresolved dispute'; END IF;
 IF t.pricing_type='hourly' AND EXISTS(SELECT FROM public.hourly_claims WHERE task_id=t.id) THEN RAISE EXCEPTION 'Use Hourly cases to decide the award without losing the shared budget';END IF;
 IF _action = 'release' THEN w := t.price; c := 0;
 ELSIF _action = 'refund' THEN w := 0; c := t.price;
 ELSIF _action = 'split' THEN w := _worker_amount; c := _client_amount;
 ELSE RAISE EXCEPTION 'Choose release, refund or split'; END IF;
 IF w IS NULL OR c IS NULL OR w::text IN ('NaN','Infinity','-Infinity') OR c::text IN ('NaN','Infinity','-Infinity') OR w < 0 OR c < 0 OR w <> round(w,2) OR c <> round(c,2) OR w+c <> t.price THEN RAISE EXCEPTION 'Amounts must be nonnegative cents and total the task price'; END IF;
 IF length(COALESCE(_note,'')) > 2000 THEN RAISE EXCEPTION 'Note is too long'; END IF;
 INSERT INTO public.dispute_resolutions(task_id,action,worker_amount,client_amount,admin_id,admin_email,admin_name,note) VALUES(t.id,_action,w,c,(select auth.uid()),(select auth.jwt())->>'email',COALESCE((SELECT name FROM public.profiles WHERE user_id=(select auth.uid())),'Admin'),NULLIF(btrim(_note),'')) RETURNING * INTO result;
 UPDATE public.tasks SET status='resolved'::public.task_status, flagged_for_admin=false WHERE id=t.id;
 RETURN result;
END; $function$;
CREATE OR REPLACE FUNCTION public.review_submission(_task_id uuid, _action text, _comment text DEFAULT NULL::text)
 RETURNS tasks
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE uid uuid := (SELECT auth.uid()); c text := NULLIF(BTRIM(COALESCE(_comment,'')),''); t public.tasks; result public.tasks; back boolean := _action IN ('revision','reject');
BEGIN
 IF _action NOT IN ('approve','revision','reject','dispute') THEN RAISE EXCEPTION 'Unknown action'; END IF;
 IF _action='revision' AND c IS NULL THEN RAISE EXCEPTION 'Explain what needs to change'; END IF;
 IF _action='reject' AND c IS NULL THEN RAISE EXCEPTION 'Give the reason for rejecting this work'; END IF;
 IF c IS NOT NULL AND length(c) > 2000 THEN RAISE EXCEPTION 'Comment is too long'; END IF;
 SELECT * INTO t FROM public.tasks WHERE id=_task_id AND client_id=uid FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'This task is not awaiting your review'; END IF;
 IF t.pricing_type='hourly' AND EXISTS(SELECT FROM public.hourly_claims WHERE task_id=t.id) THEN RAISE EXCEPTION 'Use Hours and payment to review this hourly claim'; END IF;
 IF _action='dispute' AND t.status='approved' THEN
   IF t.auto_approved_at IS NOT NULL THEN RAISE EXCEPTION 'This work was approved automatically after 24 hours without a review, so it can no longer be disputed'; END IF;
   IF t.delivered_final_at IS NOT NULL THEN RAISE EXCEPTION 'Dispute rights were forfeited when this task was marked as used/delivered final'; END IF;
   IF t.dispute_deadline IS NULL OR now() >= t.dispute_deadline THEN RAISE EXCEPTION 'The dispute window for this task has closed'; END IF;
   IF EXISTS (SELECT 1 FROM public.dispute_resolutions r WHERE r.task_id=t.id) THEN RAISE EXCEPTION 'This task already has a dispute decision'; END IF;
 ELSIF t.status <> 'submitted' THEN RAISE EXCEPTION 'This task is not awaiting your review';
 END IF;
 UPDATE public.tasks SET
  status = CASE WHEN _action='approve' THEN 'approved'::public.task_status WHEN _action='dispute' THEN 'disputed'::public.task_status ELSE 'locked'::public.task_status END,
  revision_note = CASE WHEN back THEN c ELSE NULL END,
  rejected_at = CASE WHEN _action='reject' THEN now() ELSE NULL END,
  lock_expires_at = CASE WHEN back THEN now() + CASE WHEN price < 20 THEN interval '2 hours' ELSE interval '24 hours' END ELSE lock_expires_at END,
  flagged_for_admin = (_action='dispute'),
  dispute_reason = CASE WHEN _action='dispute' THEN c ELSE NULL END,
  dispute_deadline = CASE WHEN _action='approve' THEN now() + public.dispute_window() ELSE dispute_deadline END,
  support_alerted_at = CASE WHEN _action='dispute' THEN now() ELSE support_alerted_at END,
  worker_revision_proposal = NULL, worker_revision_proposed_at = NULL
 WHERE id=t.id RETURNING * INTO result;
 RETURN result;
END; $function$;
CREATE OR REPLACE FUNCTION public.client_spending_records()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$ DECLARE u uuid:=public.require_client_tools(); BEGIN
RETURN coalesce((SELECT jsonb_agg(r ORDER BY r.at) FROM (
SELECT 'payment:'||t.id::text AS id,t.id AS task_id,t.title,t.category,t.pricing_type,t.received_payment_currency AS currency,t.paid_at AS at,t.received_payment_amount AS amount,t.status::text AS task_status,t.payment_reference AS reference FROM public.tasks t WHERE t.client_id=u AND t.paid_at IS NOT NULL AND t.received_payment_amount IS NOT NULL AND (t.pricing_type='fixed' OR (t.hourly_charge_status='paid' AND NOT EXISTS(SELECT FROM public.hourly_payments hp WHERE hp.task_id=t.id)))
UNION ALL SELECT 'hourly:'||hp.id,t.id,t.title,t.category,t.pricing_type,'USD',hp.paid_at,hp.received,t.status::text,hp.reference FROM public.hourly_payments hp JOIN public.tasks t ON t.id=hp.task_id WHERE t.client_id=u AND hp.state='paid'
UNION ALL SELECT 'extra:'||p.charge_id::text,p.task_id,t.title||' · Extra work',t.category,t.pricing_type,'USD',p.paid_at,p.total_amount,t.status::text,p.payment_reference FROM public.task_extra_charge_payments p JOIN public.tasks t ON t.id=p.task_id WHERE p.client_id=u AND p.paid_at IS NOT NULL
UNION ALL SELECT 'refund:'||f.id::text,t.id,t.title,t.category,t.pricing_type,upper(f.currency),f.completed_at,-f.amount,t.status::text,f.provider_reference FROM public.task_refunds f JOIN public.tasks t ON t.id=f.task_id WHERE f.client_id=u AND t.client_id=u AND f.status='completed' AND f.completed_at IS NOT NULL AND t.received_payment_amount IS NOT NULL AND 'whop:'||f.payment_id=t.payment_reference AND upper(f.currency)=t.received_payment_currency
) r),'[]'); END $function$;
CREATE OR REPLACE FUNCTION public.submit_task_work(_task_id uuid, _deliverable_text text, _deliverable_url text, _deliverable_file_path text DEFAULT NULL::text)
 RETURNS submissions
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  current_user_id uuid := (SELECT auth.uid());
  new_submission public.submissions; t public.tasks;
  clean_text text := NULLIF(BTRIM(COALESCE(_deliverable_text, '')), '');
  clean_url text := NULLIF(BTRIM(COALESCE(_deliverable_url, '')), '');
  clean_file text := NULLIF(BTRIM(COALESCE(_deliverable_file_path, '')), '');
BEGIN
  IF EXISTS(SELECT FROM public.tasks WHERE id=_task_id AND pricing_type='hourly') THEN PERFORM public.hourly_submit(_task_id,(SELECT hours_worked FROM public.tasks WHERE id=_task_id),coalesce(clean_text,'Work submitted'),clean_text,clean_url,clean_file,clean_text);SELECT * INTO new_submission FROM public.submissions WHERE task_id=_task_id ORDER BY submitted_at DESC LIMIT 1;RETURN new_submission;END IF;
  IF clean_url IS NULL AND clean_file IS NULL THEN RAISE EXCEPTION 'Add a link to your work or upload a file'; END IF;
  IF clean_url IS NOT NULL AND (NOT public.is_secure_link(clean_url) OR length(clean_url) > 500) THEN RAISE EXCEPTION 'Links must start with https://'; END IF;
  IF clean_file IS NOT NULL AND split_part(clean_file, '/', 1) <> _task_id::text THEN RAISE EXCEPTION 'Invalid file'; END IF;
  IF EXISTS (SELECT 1 FROM public.project_blueprints b JOIN public.blueprint_milestones m ON m.blueprint_id = b.id
             WHERE b.task_id = _task_id AND b.status = 'agreed' AND m.status = 'pending') THEN
    RAISE EXCEPTION 'Tick each phase in the Progress tab first. The final phase sends the whole project for review.';
  END IF;
  UPDATE public.tasks SET status = 'submitted'::public.task_status, revision_note = NULL
  WHERE id = _task_id AND status = 'locked'::public.task_status
    AND locked_by = current_user_id AND (lock_expires_at IS NULL OR lock_expires_at >= now())
  RETURNING * INTO t;
  IF NOT FOUND THEN RAISE EXCEPTION 'This task is not locked to you or the lock has expired'; END IF;
  INSERT INTO public.submissions (task_id, worker_id, deliverable_text, deliverable_url, deliverable_file_path)
  VALUES (_task_id, current_user_id, clean_text, clean_url, clean_file) RETURNING * INTO new_submission;
  INSERT INTO public.worker_notifications(worker_id,task_id,kind,title,body)
  VALUES (t.client_id, t.id, 'work_submitted', t.title, 'The worker submitted their work. Review the link, files and notes on your dashboard.')
  ON CONFLICT(worker_id,task_id,kind) DO UPDATE SET read_at=NULL, created_at=now(), body=EXCLUDED.body;
  RETURN new_submission;
END; $function$;
CREATE OR REPLACE FUNCTION public.task_post_expires_at(_pricing_type text,_urgent boolean,_deadline timestamptz,_created_at timestamptz) RETURNS timestamptz LANGUAGE sql IMMUTABLE SET search_path='' AS $$ SELECT CASE WHEN _pricing_type='hourly' THEN least(_created_at+public.fast_task_window(),_deadline) WHEN public.task_is_urgent(_urgent,_deadline,_created_at) THEN _deadline END $$;