CREATE EXTENSION IF NOT EXISTS pg_net;

CREATE TABLE public.push_subscriptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  endpoint text NOT NULL UNIQUE,
  p256dh text NOT NULL,
  auth text NOT NULL,
  user_agent text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX push_subscriptions_user_idx ON public.push_subscriptions(user_id);
GRANT SELECT ON public.push_subscriptions TO authenticated;
GRANT ALL ON public.push_subscriptions TO service_role;
ALTER TABLE public.push_subscriptions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Members see their own push devices" ON public.push_subscriptions
FOR SELECT TO authenticated USING ((SELECT auth.uid()) = user_id);

-- Private: the pass-code the database sends with each delivery request, and where to send it.
CREATE TABLE public.push_config (
  id boolean PRIMARY KEY DEFAULT true CHECK (id),
  dispatch_token text NOT NULL,
  function_url text NOT NULL
);
GRANT ALL ON public.push_config TO service_role;
ALTER TABLE public.push_config ENABLE ROW LEVEL SECURITY;
INSERT INTO public.push_config(dispatch_token, function_url)
VALUES (replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''), 'https://exvrwtqumlkshiyskmsy.supabase.co/functions/v1/send-push');

-- Only the browser vendors' push services: the backend posts to this address, so it must never be an arbitrary URL.
CREATE FUNCTION public.is_push_endpoint(_url text) RETURNS boolean
LANGUAGE sql IMMUTABLE SET search_path TO '' AS $$
  SELECT _url IS NOT NULL AND length(_url) <= 2000
    AND _url ~ '^https://(fcm\.googleapis\.com|[a-z0-9-]+\.push\.services\.mozilla\.com|[a-z0-9.-]+\.notify\.windows\.com|[a-z0-9.-]+\.push\.apple\.com)/'
$$;

CREATE FUNCTION public.save_push_subscription(_endpoint text, _p256dh text, _auth text, _user_agent text DEFAULT NULL) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE uid uuid := (SELECT auth.uid());
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Sign in required'; END IF;
  IF NOT public.is_push_endpoint(_endpoint) THEN RAISE EXCEPTION 'This browser''s notification service is not supported'; END IF;
  IF _p256dh IS NULL OR _p256dh !~ '^[A-Za-z0-9_-]{80,100}$' OR _auth IS NULL OR _auth !~ '^[A-Za-z0-9_-]{16,44}$' THEN
    RAISE EXCEPTION 'Notification keys are not valid';
  END IF;
  -- A device belongs to whoever enabled notifications on it last.
  DELETE FROM public.push_subscriptions WHERE endpoint = _endpoint AND user_id <> uid;
  INSERT INTO public.push_subscriptions(user_id, endpoint, p256dh, auth, user_agent)
  VALUES (uid, _endpoint, _p256dh, _auth, left(_user_agent, 300))
  ON CONFLICT (endpoint) DO UPDATE SET p256dh = EXCLUDED.p256dh, auth = EXCLUDED.auth, user_agent = EXCLUDED.user_agent, updated_at = now();
  DELETE FROM public.push_subscriptions s WHERE s.user_id = uid AND s.id NOT IN (
    SELECT k.id FROM public.push_subscriptions k WHERE k.user_id = uid ORDER BY k.updated_at DESC LIMIT 10);
END $$;
REVOKE EXECUTE ON FUNCTION public.save_push_subscription(text, text, text, text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.save_push_subscription(text, text, text, text) TO authenticated;

CREATE FUNCTION public.remove_push_subscription(_endpoint text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE uid uuid := (SELECT auth.uid());
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Sign in required'; END IF;
  DELETE FROM public.push_subscriptions WHERE endpoint = _endpoint AND user_id = uid;
END $$;
REVOKE EXECUTE ON FUNCTION public.remove_push_subscription(text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.remove_push_subscription(text) TO authenticated;

-- Asks the backend to deliver one notification row. It carries only the row id; a failure never undoes the notification.
CREATE FUNCTION public.push_notify() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE cfg public.push_config; r jsonb := to_jsonb(NEW); o jsonb; who uuid; src text := TG_ARGV[0];
BEGIN
  BEGIN
    IF src = 'direct' THEN
      IF NOT COALESCE((r->>'from_staff')::boolean, false) THEN RETURN NULL; END IF;
      who := (r->>'member_id')::uuid;
    ELSE
      who := (r->>(CASE WHEN src = 'task' THEN 'worker_id' ELSE 'user_id' END))::uuid;
      IF r->>'read_at' IS NOT NULL THEN RETURN NULL; END IF;
      IF TG_OP = 'UPDATE' THEN
        o := to_jsonb(OLD);
        -- Only an alert that fires again (new time or new text), not a read or clear.
        IF (r->>'created_at') IS NOT DISTINCT FROM (o->>'created_at') AND (r->>'body') IS NOT DISTINCT FROM (o->>'body') THEN RETURN NULL; END IF;
      END IF;
    END IF;
    IF who IS NULL OR NOT EXISTS (SELECT 1 FROM public.push_subscriptions s WHERE s.user_id = who) THEN RETURN NULL; END IF;
    SELECT * INTO cfg FROM public.push_config LIMIT 1;
    IF NOT FOUND THEN RETURN NULL; END IF;
    PERFORM net.http_post(
      url := cfg.function_url,
      body := jsonb_build_object('source', src, 'id', r->>'id'),
      headers := jsonb_build_object('Content-Type', 'application/json', 'x-push-token', cfg.dispatch_token),
      timeout_milliseconds := 8000);
  EXCEPTION WHEN OTHERS THEN NULL;
  END;
  RETURN NULL;
END $$;
REVOKE ALL ON FUNCTION public.push_notify() FROM public, anon, authenticated;

CREATE TRIGGER push_worker_notifications AFTER INSERT OR UPDATE ON public.worker_notifications FOR EACH ROW EXECUTE FUNCTION public.push_notify('task');
CREATE TRIGGER push_quote_notifications AFTER INSERT OR UPDATE ON public.quote_notifications FOR EACH ROW EXECUTE FUNCTION public.push_notify('quote');
CREATE TRIGGER push_direct_messages AFTER INSERT ON public.direct_messages FOR EACH ROW EXECUTE FUNCTION public.push_notify('direct');