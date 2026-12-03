-- ===== Favorite workers =====
CREATE TABLE public.favorite_workers (
  client_id uuid NOT NULL REFERENCES public.profiles(user_id) ON DELETE CASCADE,
  worker_id uuid NOT NULL REFERENCES public.profiles(user_id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (client_id, worker_id),
  CONSTRAINT favorite_workers_not_self CHECK (client_id <> worker_id)
);
CREATE INDEX favorite_workers_worker_id_idx ON public.favorite_workers (worker_id);
GRANT SELECT ON public.favorite_workers TO authenticated;
GRANT ALL ON public.favorite_workers TO service_role;
ALTER TABLE public.favorite_workers ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Clients read their own favorite workers" ON public.favorite_workers FOR SELECT TO authenticated USING (client_id = (SELECT auth.uid()));

CREATE FUNCTION public.set_favorite_worker(_worker_id uuid, _favorite boolean)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE uid uuid := (SELECT auth.uid());
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Sign in required'; END IF;
  IF NOT EXISTS(SELECT 1 FROM public.user_roles WHERE user_id=uid AND role='client') THEN RAISE EXCEPTION 'Only clients can save favorite workers'; END IF;
  IF EXISTS(SELECT 1 FROM public.profiles WHERE user_id=uid AND access_revoked) THEN RAISE EXCEPTION 'This account''s access has been revoked. Contact support.'; END IF;
  IF _worker_id IS NULL OR _worker_id=uid THEN RAISE EXCEPTION 'You cannot save yourself as a favorite'; END IF;
  IF NOT coalesce(_favorite,false) THEN
    DELETE FROM public.favorite_workers WHERE client_id=uid AND worker_id=_worker_id;
    RETURN false;
  END IF;
  IF NOT EXISTS(SELECT 1 FROM public.user_roles WHERE user_id=_worker_id AND role='worker') THEN RAISE EXCEPTION 'Worker not found'; END IF;
  INSERT INTO public.favorite_workers(client_id,worker_id) VALUES(uid,_worker_id) ON CONFLICT DO NOTHING;
  RETURN true;
END $$;
REVOKE EXECUTE ON FUNCTION public.set_favorite_worker(uuid,boolean) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.set_favorite_worker(uuid,boolean) TO authenticated, service_role;

-- ===== Quotation requests =====
CREATE TABLE public.quote_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id uuid NOT NULL REFERENCES public.profiles(user_id),
  title text NOT NULL,
  category text NOT NULL,
  brief text NOT NULL,
  goals text NOT NULL,
  deliverables text NOT NULL,
  requirements text,
  budget_band text CONSTRAINT quote_requests_budget_band_check CHECK (budget_band IS NULL OR budget_band IN ('5-200','201-800','800-1200','1200-5000','5000-10000','10000-plus')),
  start_date date,
  target_date date,
  reference_url text,
  tags text[] NOT NULL DEFAULT '{}',
  featured boolean NOT NULL DEFAULT false,
  status text NOT NULL DEFAULT 'open' CONSTRAINT quote_requests_status_check CHECK (status IN ('open','closed')),
  created_at timestamptz NOT NULL DEFAULT now(),
  closed_at timestamptz
);
CREATE INDEX quote_requests_client_id_idx ON public.quote_requests (client_id);
CREATE INDEX quote_requests_open_idx ON public.quote_requests (status, featured DESC, created_at DESC);
GRANT SELECT ON public.quote_requests TO authenticated;
GRANT ALL ON public.quote_requests TO service_role;
ALTER TABLE public.quote_requests ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Clients and staff read quotation requests" ON public.quote_requests FOR SELECT TO authenticated
  USING (client_id = (SELECT auth.uid()) OR (SELECT public.is_admin()));
CREATE TRIGGER block_revoked_account BEFORE INSERT ON public.quote_requests FOR EACH ROW EXECUTE FUNCTION public.block_revoked_account('client_id');

CREATE TABLE public.quote_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  quote_request_id uuid NOT NULL REFERENCES public.quote_requests(id),
  worker_id uuid NOT NULL REFERENCES public.profiles(user_id),
  sender_id uuid NOT NULL REFERENCES public.profiles(user_id),
  sender_name text NOT NULL,
  body text NOT NULL,
  quoted_amount numeric CONSTRAINT quote_messages_amount_check CHECK (quoted_amount IS NULL OR quoted_amount > 0),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX quote_messages_thread_idx ON public.quote_messages (quote_request_id, worker_id, created_at);
CREATE INDEX quote_messages_worker_id_idx ON public.quote_messages (worker_id);
CREATE INDEX quote_messages_sender_id_idx ON public.quote_messages (sender_id);
GRANT SELECT ON public.quote_messages TO authenticated;
GRANT ALL ON public.quote_messages TO service_role;
ALTER TABLE public.quote_messages ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Conversation members and staff read quotation messages" ON public.quote_messages FOR SELECT TO authenticated
  USING (worker_id = (SELECT auth.uid())
    OR EXISTS(SELECT 1 FROM public.quote_requests q WHERE q.id = quote_request_id AND q.client_id = (SELECT auth.uid()))
    OR (SELECT public.is_admin()));
CREATE TRIGGER block_revoked_account BEFORE INSERT ON public.quote_messages FOR EACH ROW EXECUTE FUNCTION public.block_revoked_account('sender_id');

CREATE TABLE public.quote_notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(user_id),
  quote_request_id uuid NOT NULL REFERENCES public.quote_requests(id),
  worker_id uuid NOT NULL REFERENCES public.profiles(user_id),
  kind text NOT NULL CONSTRAINT quote_notifications_kind_check CHECK (kind IN ('quote_response','quote_reply')),
  title text NOT NULL,
  body text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  read_at timestamptz,
  cleared_at timestamptz,
  UNIQUE (user_id, quote_request_id, worker_id)
);
CREATE INDEX quote_notifications_quote_request_id_idx ON public.quote_notifications (quote_request_id);
CREATE INDEX quote_notifications_worker_id_idx ON public.quote_notifications (worker_id);
GRANT SELECT ON public.quote_notifications TO authenticated;
GRANT ALL ON public.quote_notifications TO service_role;
ALTER TABLE public.quote_notifications ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Members read their own quotation notifications" ON public.quote_notifications FOR SELECT TO authenticated USING (user_id = (SELECT auth.uid()));

CREATE FUNCTION public.create_quote_request(_title text, _category text, _brief text, _goals text, _deliverables text, _requirements text DEFAULT NULL, _budget_band text DEFAULT NULL, _start_date date DEFAULT NULL, _target_date date DEFAULT NULL, _reference_url text DEFAULT NULL, _tags text[] DEFAULT '{}')
RETURNS public.quote_requests LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE uid uuid := (SELECT auth.uid()); p public.profiles; result public.quote_requests; clean_tags text[];
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Sign in required'; END IF;
  IF NOT EXISTS(SELECT 1 FROM public.user_roles WHERE user_id=uid AND role='client') THEN RAISE EXCEPTION 'Only clients can request a quotation'; END IF;
  SELECT * INTO p FROM public.profiles WHERE user_id=uid;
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
END $$;
REVOKE EXECUTE ON FUNCTION public.create_quote_request(text,text,text,text,text,text,text,date,date,text,text[]) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.create_quote_request(text,text,text,text,text,text,text,date,date,text,text[]) TO authenticated, service_role;

CREATE FUNCTION public.close_quote_request(_quote_id uuid)
RETURNS public.quote_requests LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE uid uuid := (SELECT auth.uid()); result public.quote_requests;
BEGIN
  UPDATE public.quote_requests SET status='closed', closed_at=now() WHERE id=_quote_id AND client_id=uid AND status='open' RETURNING * INTO result;
  IF NOT FOUND THEN RAISE EXCEPTION 'Only the client can close an open quotation request'; END IF;
  RETURN result;
END $$;
REVOKE EXECUTE ON FUNCTION public.close_quote_request(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.close_quote_request(uuid) TO authenticated, service_role;

CREATE FUNCTION public.send_quote_message(_quote_id uuid, _worker_id uuid, _body text, _amount numeric DEFAULT NULL)
RETURNS public.quote_messages LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE uid uuid := (SELECT auth.uid()); q public.quote_requests; thread_worker uuid; amount numeric; who text; result public.quote_messages; recipient uuid;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Sign in required'; END IF;
  SELECT * INTO q FROM public.quote_requests WHERE id=_quote_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Quotation request not found'; END IF;
  IF q.status<>'open' THEN RAISE EXCEPTION 'This quotation request is closed'; END IF;
  IF _body IS NULL OR length(btrim(_body)) NOT BETWEEN 1 AND 5000 THEN RAISE EXCEPTION 'Enter a message up to 5000 characters'; END IF;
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
END $$;
REVOKE EXECUTE ON FUNCTION public.send_quote_message(uuid,uuid,text,numeric) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.send_quote_message(uuid,uuid,text,numeric) TO authenticated, service_role;

-- Everything the Quotations screen and Home need: own requests, open requests and requests the caller has a conversation in. Never the client's id or contact details.
CREATE FUNCTION public.quote_center()
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO '' AS $$
DECLARE uid uuid := (SELECT auth.uid());
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Sign in required'; END IF;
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
END $$;
REVOKE EXECUTE ON FUNCTION public.quote_center() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.quote_center() TO authenticated, service_role;

CREATE FUNCTION public.mark_quote_notification_read(_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
BEGIN
  UPDATE public.quote_notifications SET read_at=now() WHERE id=_id AND user_id=(SELECT auth.uid()) AND read_at IS NULL;
END $$;
REVOKE EXECUTE ON FUNCTION public.mark_quote_notification_read(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.mark_quote_notification_read(uuid) TO authenticated, service_role;

-- "Mark all read" and "Clear all" cover quotation alerts too.
CREATE OR REPLACE FUNCTION public.mark_all_worker_notifications_read()
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE uid uuid := (SELECT auth.uid());
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Sign in first'; END IF;
  UPDATE public.worker_notifications SET read_at=now() WHERE worker_id=uid AND read_at IS NULL;
  UPDATE public.verification_reminders SET read_at=now() WHERE user_id=uid AND read_at IS NULL;
  UPDATE public.quote_notifications SET read_at=now() WHERE user_id=uid AND read_at IS NULL;
END $$;

CREATE OR REPLACE FUNCTION public.clear_all_worker_notifications()
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE uid uuid := (SELECT auth.uid());
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Sign in first'; END IF;
  UPDATE public.worker_notifications SET cleared_at=now(), read_at=coalesce(read_at,now()) WHERE worker_id=uid AND cleared_at IS NULL;
  UPDATE public.verification_reminders SET cleared_at=now(), read_at=coalesce(read_at,now()) WHERE user_id=uid AND cleared_at IS NULL;
  UPDATE public.quote_notifications SET cleared_at=now(), read_at=coalesce(read_at,now()) WHERE user_id=uid AND cleared_at IS NULL;
END $$;