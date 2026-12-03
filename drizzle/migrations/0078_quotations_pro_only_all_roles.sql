-- Quotations are Pro-only for every role (owner's decision): the plan alone decides, not the active role.
CREATE OR REPLACE FUNCTION public.quote_access(_user_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  SELECT coalesce((SELECT coalesce(p.plan,'free')='pro' FROM public.profiles p WHERE p.user_id=_user_id), false);
$function$;
REVOKE ALL ON FUNCTION public.quote_access(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.quote_access(uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.send_quote_message(_quote_id uuid, _worker_id uuid, _body text, _amount numeric DEFAULT NULL::numeric)
 RETURNS quote_messages
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE uid uuid := (SELECT auth.uid()); q public.quote_requests; thread_worker uuid; amount numeric; who text; result public.quote_messages; recipient uuid;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Sign in required'; END IF;
  SELECT * INTO q FROM public.quote_requests WHERE id=_quote_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Quotation request not found'; END IF;
  IF q.status<>'open' THEN RAISE EXCEPTION 'This quotation request is closed'; END IF;
  IF _body IS NULL OR length(btrim(_body)) NOT BETWEEN 1 AND 5000 THEN RAISE EXCEPTION 'Enter a message up to 5000 characters'; END IF;
  IF NOT public.quote_access(uid) THEN RAISE EXCEPTION 'Quotations are available on the Pro plan.'; END IF;
  IF uid=q.client_id THEN
    -- The client replies only inside a conversation a worker has started.
    IF _worker_id IS NULL OR NOT EXISTS(SELECT 1 FROM public.quote_messages m WHERE m.quote_request_id=q.id AND m.worker_id=_worker_id) THEN RAISE EXCEPTION 'You can reply once a worker has responded'; END IF;
    thread_worker := _worker_id; amount := NULL; recipient := _worker_id;
  ELSE
    IF NOT EXISTS(SELECT 1 FROM public.user_roles WHERE user_id=uid AND role='worker') THEN RAISE EXCEPTION 'Only workers can respond to a quotation request'; END IF;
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