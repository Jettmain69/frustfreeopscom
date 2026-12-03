-- Quotations are a Pro-only area. Clients need the Pro plan; workers follow worker_pro_required() (paused = every worker).
CREATE OR REPLACE FUNCTION public.quote_access(_user_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  SELECT coalesce((SELECT CASE WHEN public.active_role(p.user_id)::text='worker'
                               THEN NOT public.worker_pro_required() OR coalesce(p.plan,'free')='pro'
                               ELSE coalesce(p.plan,'free')='pro' END
                   FROM public.profiles p WHERE p.user_id=_user_id), false);
$function$;
REVOKE ALL ON FUNCTION public.quote_access(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.quote_access(uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.create_quote_request(_title text, _category text, _brief text, _goals text, _deliverables text, _requirements text DEFAULT NULL::text, _budget_band text DEFAULT NULL::text, _start_date date DEFAULT NULL::date, _target_date date DEFAULT NULL::date, _reference_url text DEFAULT NULL::text, _tags text[] DEFAULT '{}'::text[])
 RETURNS quote_requests
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE uid uuid := (SELECT auth.uid()); p public.profiles; result public.quote_requests; clean_tags text[];
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Sign in required'; END IF;
  IF NOT EXISTS(SELECT 1 FROM public.user_roles WHERE user_id=uid AND role='client') THEN RAISE EXCEPTION 'Only clients can request a quotation'; END IF;
  SELECT * INTO p FROM public.profiles WHERE user_id=uid;
  IF coalesce(p.plan,'free')<>'pro' THEN RAISE EXCEPTION 'Quotations are available on the Pro plan. Upgrade to Pro to request a quotation.'; END IF;
  IF NOT (length(btrim(coalesce(p.business_name,''))) BETWEEN 2 AND 120 AND length(btrim(coalesce(p.typical_needs,''))) BETWEEN 3 AND 1000) THEN RAISE EXCEPTION 'Complete profile setup before requesting a quotation'; END IF;
  IF length(btrim(coalesce(_title,''))) NOT BETWEEN 5 AND 140 THEN RAISE EXCEPTION 'Enter a project title of 5 to 140 characters'; END IF;
  IF length(btrim(coalesce(_category,''))) NOT BETWEEN 1 AND 60 THEN RAISE EXCEPTION 'Choose a category'; END IF;
  IF length(btrim(coalesce(_brief,''))) NOT BETWEEN 100 AND 8000 THEN RAISE EXCEPTION 'Describe the project in at least 100 characters'; END IF;
  IF length(btrim(coalesce(_goals,''))) NOT BETWEEN 20 AND 3000 THEN RAISE EXCEPTION 'Describe your goals in at least 20 characters'; END IF;
  IF length(btrim(coalesce(_deliverables,''))) NOT BETWEEN 20 AND 3000 THEN RAISE EXCEPTION 'List the deliverables in at least 20 characters'; END IF;
  IF length(btrim(coalesce(_requirements,''))) > 3000 THEN RAISE EXCEPTION 'Keep the requirements under 3000 characters'; END IF;
  IF _target_date IS NOT NULL AND _target_date < current_date THEN RAISE EXCEPTION 'The target date cannot be in the past'; END IF;
  IF _start_date IS NOT NULL AND _target_date IS NOT NULL AND _start_date > _target_date THEN RAISE EXCEPTION 'The start date must be before the target date'; END IF;
  IF nullif(btrim(coalesce(_reference_url,'')),'') IS NOT NULL AND NOT public.is_secure_link(btrim(_reference_url)) THEN RAISE EXCEPTION 'The reference link must start with https://'; END IF;
  clean_tags := public.normalized_task_tags(coalesce(_tags,'{}'));
  IF cardinality(clean_tags) > 20 THEN RAISE EXCEPTION 'Add no more than 20 tags'; END IF;
  -- Featured is decided here from the client's plan, never by the caller.
  INSERT INTO public.quote_requests(client_id,title,category,brief,goals,deliverables,requirements,budget_band,start_date,target_date,reference_url,tags,featured)
  VALUES(uid,btrim(_title),btrim(_category),btrim(_brief),btrim(_goals),btrim(_deliverables),nullif(btrim(coalesce(_requirements,'')),''),nullif(btrim(coalesce(_budget_band,'')),''),_start_date,_target_date,nullif(btrim(coalesce(_reference_url,'')),''),clean_tags,coalesce(p.plan,'free')='pro')
  RETURNING * INTO result;
  RETURN result;
END $function$;

CREATE OR REPLACE FUNCTION public.quote_center()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE uid uuid := (SELECT auth.uid());
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Sign in required'; END IF;
  -- Members without access to the Pro-only Quotations area get an empty list.
  IF NOT public.quote_access(uid) THEN RETURN '[]'::jsonb; END IF;
  RETURN coalesce((SELECT jsonb_agg(jsonb_build_object(
      'id',q.id,'title',q.title,'category',q.category,'brief',q.brief,'goals',q.goals,'deliverables',q.deliverables,'requirements',q.requirements,
      'budget_band',q.budget_band,'start_date',q.start_date,'target_date',q.target_date,'reference_url',q.reference_url,'tags',q.tags,
      'featured',q.featured,'status',q.status,'created_at',q.created_at,
      'client_name',coalesce(nullif(btrim(p.name),''),'Client'),'client_avatar_url',p.avatar_url,
      'mine',q.client_id=uid,
      'threads',coalesce((SELECT jsonb_agg(jsonb_build_object('worker_id',th.worker_id,'worker_name',coalesce(nullif(btrim(wp.name),''),'Worker'),'worker_avatar_url',wp.avatar_url,'last_message_at',th.last_at,'message_count',th.n,'latest_amount',th.amount) ORDER BY th.last_at DESC)
        FROM (SELECT m.worker_id, max(m.created_at) AS last_at, count(*)::int AS n,
                (SELECT m2.quoted_amount FROM public.quote_messages m2 WHERE m2.quote_request_id=q.id AND m2.worker_id=m.worker_id AND m2.quoted_amount IS NOT NULL ORDER BY m2.created_at DESC LIMIT 1) AS amount
              FROM public.quote_messages m WHERE m.quote_request_id=q.id AND (q.client_id=uid OR m.worker_id=uid) GROUP BY m.worker_id) th
        LEFT JOIN public.profiles wp ON wp.user_id=th.worker_id),'[]'::jsonb))
      ORDER BY q.featured DESC, q.created_at DESC, q.id)
    FROM public.quote_requests q
    LEFT JOIN public.profiles p ON p.user_id=q.client_id
    WHERE q.client_id=uid
       OR (q.status='open' AND NOT coalesce(p.access_revoked,false))
       OR EXISTS(SELECT 1 FROM public.quote_messages m WHERE m.quote_request_id=q.id AND m.worker_id=uid)), '[]'::jsonb);
END $function$;

CREATE OR REPLACE FUNCTION public.send_quote_message(_quote_id uuid, _worker_id uuid, _body text, _amount numeric DEFAULT NULL::numeric)
 RETURNS quote_messages
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE uid uuid := (SELECT auth.uid()); q public.quote_requests; thread_worker uuid; amount numeric; who text; result public.quote_messages; recipient uuid; is_pro boolean;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Sign in required'; END IF;
  SELECT * INTO q FROM public.quote_requests WHERE id=_quote_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Quotation request not found'; END IF;
  IF q.status<>'open' THEN RAISE EXCEPTION 'This quotation request is closed'; END IF;
  IF _body IS NULL OR length(btrim(_body)) NOT BETWEEN 1 AND 5000 THEN RAISE EXCEPTION 'Enter a message up to 5000 characters'; END IF;
  is_pro := coalesce((SELECT coalesce(p.plan,'free')='pro' FROM public.profiles p WHERE p.user_id=uid), false);
  IF uid=q.client_id THEN
    IF NOT is_pro THEN RAISE EXCEPTION 'Quotations are available on the Pro plan. Upgrade to Pro to reply.'; END IF;
    -- The client replies only inside a conversation a worker has started.
    IF _worker_id IS NULL OR NOT EXISTS(SELECT 1 FROM public.quote_messages m WHERE m.quote_request_id=q.id AND m.worker_id=_worker_id) THEN RAISE EXCEPTION 'You can reply once a worker has responded'; END IF;
    thread_worker := _worker_id; amount := NULL; recipient := _worker_id;
  ELSE
    IF NOT EXISTS(SELECT 1 FROM public.user_roles WHERE user_id=uid AND role='worker') THEN RAISE EXCEPTION 'Only workers can respond to a quotation request'; END IF;
    IF public.worker_pro_required() AND NOT is_pro THEN RAISE EXCEPTION 'Quotations are available on the Pro plan.'; END IF;
    IF NOT public.worker_payout_verified(uid) THEN RAISE EXCEPTION 'Complete automated payout verification to respond to quotation requests.'; END IF;
    IF _amount IS NOT NULL AND (_amount <= 0 OR _amount > 1000000) THEN RAISE EXCEPTION 'Enter a quote between $0.01 and $1,000,000'; END IF;
    thread_worker := uid; amount := round(_amount,2); recipient := q.client_id;
  END IF;
  SELECT coalesce(nullif(btrim(p.name),''),'A member') INTO who FROM public.profiles p WHERE p.user_id=uid;
  INSERT INTO public.quote_messages(quote_request_id,worker_id,sender_id,sender_name,body,quoted_amount)
  VALUES(q.id,thread_worker,uid,coalesce(who,'A member'),btrim(_body),amount) RETURNING * INTO result;
  INSERT INTO public.quote_notifications(user_id,quote_request_id,worker_id,kind,title,body)
  VALUES(recipient,q.id,thread_worker,
    CASE WHEN uid=q.client_id THEN 'quote_reply' ELSE 'quote_response' END,
    q.title,
    CASE WHEN uid=q.client_id THEN coalesce(who,'The client') || ' replied about this quotation request. Open it to read and respond.'
         WHEN amount IS NOT NULL THEN coalesce(who,'A worker') || ' sent a quote for your quotation request. Open it to read and reply.'
         ELSE coalesce(who,'A worker') || ' responded to your quotation request. Open it to read and reply.' END)
  ON CONFLICT (user_id,quote_request_id,worker_id) DO UPDATE SET read_at=NULL, cleared_at=NULL, created_at=now(), kind=EXCLUDED.kind, title=EXCLUDED.title, body=EXCLUDED.body;
  RETURN result;
END $function$;