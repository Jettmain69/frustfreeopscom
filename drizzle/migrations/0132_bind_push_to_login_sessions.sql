ALTER TABLE public.push_subscriptions ADD COLUMN session_id uuid;
CREATE INDEX push_subscriptions_session_idx ON public.push_subscriptions(session_id);
COMMENT ON COLUMN public.push_subscriptions.session_id IS 'Auth session that enabled push; unbound legacy subscriptions are excluded from delivery.';
CREATE OR REPLACE FUNCTION public.save_push_subscription(_endpoint text, _p256dh text, _auth text, _user_agent text DEFAULT NULL) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE uid uuid := (SELECT auth.uid()); sid uuid := nullif(auth.jwt()->>'session_id', '')::uuid;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Sign in required'; END IF;
  IF sid IS NULL OR NOT EXISTS (SELECT 1 FROM auth.sessions s WHERE s.id = sid AND s.user_id = uid AND (s.not_after IS NULL OR s.not_after > now())) THEN RAISE EXCEPTION 'Sign in again to enable notifications on this device'; END IF;
  IF NOT public.is_push_endpoint(_endpoint) THEN RAISE EXCEPTION 'This browser''s notification service is not supported'; END IF;
  IF _p256dh IS NULL OR _p256dh !~ '^[A-Za-z0-9_-]{80,100}$' OR _auth IS NULL OR _auth !~ '^[A-Za-z0-9_-]{16,44}$' THEN RAISE EXCEPTION 'Notification keys are not valid'; END IF;
  DELETE FROM public.push_subscriptions WHERE endpoint = _endpoint AND user_id <> uid;
  INSERT INTO public.push_subscriptions(user_id, session_id, endpoint, p256dh, auth, user_agent)
  VALUES (uid, sid, _endpoint, _p256dh, _auth, left(_user_agent, 300))
  ON CONFLICT (endpoint) DO UPDATE SET session_id = EXCLUDED.session_id, p256dh = EXCLUDED.p256dh, auth = EXCLUDED.auth, user_agent = EXCLUDED.user_agent, updated_at = now();
  DELETE FROM public.push_subscriptions s WHERE s.user_id = uid AND s.id NOT IN (SELECT k.id FROM public.push_subscriptions k WHERE k.user_id = uid ORDER BY k.updated_at DESC LIMIT 10);
END $$;
REVOKE ALL ON FUNCTION public.save_push_subscription(text,text,text,text) FROM public,anon;
GRANT EXECUTE ON FUNCTION public.save_push_subscription(text,text,text,text) TO authenticated;
CREATE FUNCTION public.active_push_subscriptions(_user_id uuid)
RETURNS TABLE(id uuid, endpoint text, p256dh text, auth text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO '' AS $$
 SELECT p.id,p.endpoint,p.p256dh,p.auth FROM public.push_subscriptions p
 JOIN auth.sessions s ON s.id=p.session_id AND s.user_id=p.user_id
 WHERE p.user_id=_user_id AND (s.not_after IS NULL OR s.not_after>now())
 ORDER BY p.updated_at DESC,p.id LIMIT 10
$$;
REVOKE ALL ON FUNCTION public.active_push_subscriptions(uuid) FROM public,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.active_push_subscriptions(uuid) TO service_role;