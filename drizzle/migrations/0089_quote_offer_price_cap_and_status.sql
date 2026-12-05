CREATE OR REPLACE FUNCTION public.submit_quote_offer(_quote_id uuid, _amount numeric, _details text)
RETURNS public.quote_offers LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE uid uuid := (SELECT auth.uid()); q public.quote_requests; o public.quote_offers; who text; d text := btrim(coalesce(_details,''));
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Sign in required'; END IF;
  SELECT * INTO q FROM public.quote_requests WHERE id=_quote_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Quotation request not found'; END IF;
  IF q.status<>'open' THEN RAISE EXCEPTION 'This quotation request is closed'; END IF;
  IF uid=q.client_id THEN RAISE EXCEPTION 'You cannot quote on your own request'; END IF;
  IF NOT public.quote_access(uid) THEN RAISE EXCEPTION 'Quotations are available on the Pro plan.'; END IF;
  IF NOT EXISTS(SELECT 1 FROM public.user_roles WHERE user_id=uid AND role='worker') THEN RAISE EXCEPTION 'Only workers can send a quote'; END IF;
  IF NOT public.worker_payout_verified(uid) THEN RAISE EXCEPTION 'Complete automated payout verification to respond to quotation requests.'; END IF;
  -- Projects of $400 or more are not open yet, so a quote must stay under that to be payable.
  IF _amount IS NULL OR _amount::text IN ('NaN','Infinity','-Infinity') OR _amount <= 0 OR _amount >= 400 OR _amount <> round(_amount,2) THEN RAISE EXCEPTION 'Enter a quote under $400 with no more than two decimals'; END IF;
  IF length(d) NOT BETWEEN 20 AND 5000 THEN RAISE EXCEPTION 'Describe your quote in 20 to 5,000 characters'; END IF;
  IF EXISTS(SELECT 1 FROM public.quote_offers WHERE quote_request_id=q.id AND worker_id=uid AND status<>'pending') THEN RAISE EXCEPTION 'The client has already decided on your quote for this request'; END IF;
  INSERT INTO public.quote_offers(quote_request_id,worker_id,amount,details) VALUES(q.id,uid,_amount,d)
  ON CONFLICT (quote_request_id,worker_id) DO UPDATE SET amount=EXCLUDED.amount, details=EXCLUDED.details, updated_at=now()
  RETURNING * INTO o;
  SELECT coalesce(nullif(btrim(p.name),''),'A worker') INTO who FROM public.profiles p WHERE p.user_id=uid;
  INSERT INTO public.quote_messages(quote_request_id,worker_id,sender_id,sender_name,body,quoted_amount)
  VALUES(q.id,uid,uid,coalesce(who,'A worker'),d,_amount);
  INSERT INTO public.quote_notifications(user_id,quote_request_id,worker_id,kind,title,body)
  VALUES(q.client_id,q.id,uid,'quote_response',q.title,coalesce(who,'A worker') || ' is interested and sent a quote for your quotation request. Open it to accept or reject.')
  ON CONFLICT (user_id,quote_request_id,worker_id) DO UPDATE SET read_at=NULL, cleared_at=NULL, created_at=now(), kind=EXCLUDED.kind, title=EXCLUDED.title, body=EXCLUDED.body;
  RETURN o;
END $$;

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
      'threads',coalesce((SELECT jsonb_agg(jsonb_build_object('worker_id',th.worker_id,'worker_name',coalesce(nullif(btrim(wp.name),''),'Worker'),'worker_avatar_url',wp.avatar_url,'last_message_at',th.last_at,'message_count',th.n,'latest_amount',th.amount,
          'offer_id',o.id,'offer_status',o.status,'offer_amount',o.amount,'offer_details',o.details,'offer_post_id',o.post_id,'offer_task_id',o.task_id) ORDER BY th.last_at DESC)
        FROM (SELECT m.worker_id, max(m.created_at) AS last_at, count(*)::int AS n,
                (SELECT m2.quoted_amount FROM public.quote_messages m2 WHERE m2.quote_request_id=q.id AND m2.worker_id=m.worker_id AND m2.quoted_amount IS NOT NULL ORDER BY m2.created_at DESC LIMIT 1) AS amount
              FROM public.quote_messages m WHERE m.quote_request_id=q.id AND (q.client_id=uid OR m.worker_id=uid) GROUP BY m.worker_id) th
        LEFT JOIN public.profiles wp ON wp.user_id=th.worker_id
        LEFT JOIN public.quote_offers o ON o.quote_request_id=q.id AND o.worker_id=th.worker_id),'[]'::jsonb))
      ORDER BY q.featured DESC, q.created_at DESC, q.id)
    FROM public.quote_requests q
    LEFT JOIN public.profiles p ON p.user_id=q.client_id
    WHERE q.client_id=uid
       OR (q.status='open' AND NOT coalesce(p.access_revoked,false))
       OR EXISTS(SELECT 1 FROM public.quote_messages m WHERE m.quote_request_id=q.id AND m.worker_id=uid)), '[]'::jsonb);
END $function$;