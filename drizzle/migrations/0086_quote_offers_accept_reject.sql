ALTER TABLE public.quote_requests ADD COLUMN accepted_worker_id uuid REFERENCES public.profiles(user_id);
CREATE INDEX quote_requests_accepted_worker_id_idx ON public.quote_requests (accepted_worker_id);

CREATE TABLE public.quote_offers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  quote_request_id uuid NOT NULL REFERENCES public.quote_requests(id),
  worker_id uuid NOT NULL REFERENCES public.profiles(user_id),
  amount numeric NOT NULL CONSTRAINT quote_offers_amount_check CHECK (amount > 0),
  details text NOT NULL,
  status text NOT NULL DEFAULT 'pending' CONSTRAINT quote_offers_status_check CHECK (status IN ('pending','accepted','rejected')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  decided_at timestamptz,
  UNIQUE (quote_request_id, worker_id)
);
GRANT SELECT ON public.quote_offers TO authenticated;
GRANT ALL ON public.quote_offers TO service_role;
ALTER TABLE public.quote_offers ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Quote owner, request client and staff read quote offers" ON public.quote_offers FOR SELECT TO authenticated
  USING (worker_id = (SELECT auth.uid())
    OR EXISTS(SELECT 1 FROM public.quote_requests q WHERE q.id = quote_request_id AND q.client_id = (SELECT auth.uid()))
    OR (SELECT public.is_admin()));
CREATE INDEX quote_offers_worker_id_idx ON public.quote_offers (worker_id);
CREATE UNIQUE INDEX quote_offers_one_accepted ON public.quote_offers (quote_request_id) WHERE status = 'accepted';
CREATE TRIGGER block_revoked_account BEFORE INSERT ON public.quote_offers FOR EACH ROW EXECUTE FUNCTION public.block_revoked_account('worker_id');

ALTER TABLE public.quote_notifications DROP CONSTRAINT quote_notifications_kind_check;
ALTER TABLE public.quote_notifications ADD CONSTRAINT quote_notifications_kind_check CHECK (kind IN ('quote_response','quote_reply','quote_accepted','quote_rejected'));

-- A worker's quote: many workers may quote on one request; each keeps one quote and may update it while it is pending.
CREATE FUNCTION public.submit_quote_offer(_quote_id uuid, _amount numeric, _details text)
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
  IF _amount IS NULL OR _amount <= 0 OR _amount > 1000000 OR _amount <> round(_amount,2) THEN RAISE EXCEPTION 'Enter a quote between $0.01 and $1,000,000 with no more than two decimals'; END IF;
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
REVOKE EXECUTE ON FUNCTION public.submit_quote_offer(uuid,numeric,text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.submit_quote_offer(uuid,numeric,text) TO authenticated, service_role;

-- The client's decision: rejecting leaves the request open for other quotes; accepting one rejects the rest and closes the request.
CREATE FUNCTION public.decide_quote_offer(_offer_id uuid, _accept boolean)
RETURNS public.quote_offers LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE uid uuid := (SELECT auth.uid()); q public.quote_requests; o public.quote_offers;
BEGIN
  IF uid IS NULL OR _accept IS NULL THEN RAISE EXCEPTION 'Sign in and choose accept or reject'; END IF;
  SELECT * INTO o FROM public.quote_offers WHERE id=_offer_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Quote not found'; END IF;
  SELECT * INTO q FROM public.quote_requests WHERE id=o.quote_request_id FOR UPDATE;
  IF q.client_id<>uid THEN RAISE EXCEPTION 'Quote not found'; END IF;
  IF NOT public.quote_access(uid) THEN RAISE EXCEPTION 'Quotations are available on the Pro plan.'; END IF;
  IF q.status<>'open' THEN RAISE EXCEPTION 'This quotation request is closed'; END IF;
  SELECT * INTO o FROM public.quote_offers WHERE id=_offer_id FOR UPDATE;
  IF o.status<>'pending' THEN RAISE EXCEPTION 'This quote has already been decided'; END IF;
  IF _accept THEN
    -- Everyone else who was still waiting is told their quote was not chosen.
    INSERT INTO public.quote_notifications(user_id,quote_request_id,worker_id,kind,title,body)
    SELECT x.worker_id,q.id,x.worker_id,'quote_rejected',q.title,'The client chose another quote for this quotation request.'
    FROM public.quote_offers x WHERE x.quote_request_id=q.id AND x.status='pending' AND x.id<>o.id
    ON CONFLICT (user_id,quote_request_id,worker_id) DO UPDATE SET read_at=NULL, cleared_at=NULL, created_at=now(), kind=EXCLUDED.kind, title=EXCLUDED.title, body=EXCLUDED.body;
    UPDATE public.quote_offers SET status='rejected', decided_at=now() WHERE quote_request_id=q.id AND status='pending' AND id<>o.id;
    UPDATE public.quote_offers SET status='accepted', decided_at=now() WHERE id=o.id RETURNING * INTO o;
    UPDATE public.quote_requests SET status='closed', closed_at=now(), accepted_worker_id=o.worker_id WHERE id=q.id;
  ELSE
    UPDATE public.quote_offers SET status='rejected', decided_at=now() WHERE id=o.id RETURNING * INTO o;
  END IF;
  INSERT INTO public.quote_notifications(user_id,quote_request_id,worker_id,kind,title,body)
  VALUES(o.worker_id,q.id,o.worker_id,CASE WHEN _accept THEN 'quote_accepted' ELSE 'quote_rejected' END,q.title,
    CASE WHEN _accept THEN 'The client accepted your quote. Open the conversation to arrange the next steps.' ELSE 'The client rejected your quote for this quotation request.' END)
  ON CONFLICT (user_id,quote_request_id,worker_id) DO UPDATE SET read_at=NULL, cleared_at=NULL, created_at=now(), kind=EXCLUDED.kind, title=EXCLUDED.title, body=EXCLUDED.body;
  RETURN o;
END $$;
REVOKE EXECUTE ON FUNCTION public.decide_quote_offer(uuid,boolean) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.decide_quote_offer(uuid,boolean) TO authenticated, service_role;

-- Messages: a closed request stays read-only, except the conversation with the worker whose quote was accepted.
CREATE OR REPLACE FUNCTION public.send_quote_message(_quote_id uuid, _worker_id uuid, _body text, _amount numeric DEFAULT NULL::numeric)
 RETURNS public.quote_messages
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE uid uuid := (SELECT auth.uid()); q public.quote_requests; thread_worker uuid; amount numeric; who text; result public.quote_messages; recipient uuid;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Sign in required'; END IF;
  SELECT * INTO q FROM public.quote_requests WHERE id=_quote_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Quotation request not found'; END IF;
  IF q.status<>'open' AND q.accepted_worker_id IS DISTINCT FROM (CASE WHEN uid=q.client_id THEN _worker_id ELSE uid END) THEN RAISE EXCEPTION 'This quotation request is closed'; END IF;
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

-- The one read path: each conversation now carries that worker's quote and its status.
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
          'offer_id',o.id,'offer_status',o.status,'offer_amount',o.amount,'offer_details',o.details) ORDER BY th.last_at DESC)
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