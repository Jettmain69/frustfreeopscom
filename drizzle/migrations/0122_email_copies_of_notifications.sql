ALTER TABLE public.push_config ADD COLUMN email_function_url text NOT NULL
  DEFAULT 'https://exvrwtqumlkshiyskmsy.supabase.co/functions/v1/send-notification-email';

-- An unread alert that fires again inside this window is covered by the email already sent.
CREATE FUNCTION public.email_refire_window() RETURNS interval
LANGUAGE sql IMMUTABLE SET search_path TO '' AS $$ SELECT interval '30 minutes' $$;
REVOKE ALL ON FUNCTION public.email_refire_window() FROM public, anon, authenticated;

-- The member who gets an email copy of this row, or NULL when none is due.
CREATE FUNCTION public.email_copy_recipient(_src text, _op text, _new jsonb, _old jsonb) RETURNS uuid
LANGUAGE plpgsql STABLE SET search_path TO '' AS $$
DECLARE who uuid;
BEGIN
  IF _src = 'direct' THEN
    IF _op <> 'INSERT' OR NOT COALESCE((_new->>'from_staff')::boolean, false) THEN RETURN NULL; END IF;
    RETURN (_new->>'member_id')::uuid;
  ELSIF _src = 'support' THEN
    IF _op <> 'INSERT' THEN RETURN NULL; END IF;
    SELECT t.user_id INTO who FROM public.support_tickets t WHERE t.id = (_new->>'ticket_id')::uuid;
    IF who IS NULL OR who = (_new->>'author_id')::uuid THEN RETURN NULL; END IF;
    RETURN who;
  ELSIF _src IN ('task', 'quote') THEN
    IF _new->>'read_at' IS NOT NULL THEN RETURN NULL; END IF;
    IF _op = 'UPDATE' THEN
      -- Only an alert that fires again (new time or new text), not a read or clear.
      IF (_new->>'created_at') IS NOT DISTINCT FROM (_old->>'created_at') AND (_new->>'body') IS NOT DISTINCT FROM (_old->>'body') THEN RETURN NULL; END IF;
      IF _old->>'read_at' IS NULL AND (_old->>'created_at')::timestamptz > now() - public.email_refire_window() THEN RETURN NULL; END IF;
    END IF;
    RETURN (_new->>(CASE WHEN _src = 'task' THEN 'worker_id' ELSE 'user_id' END))::uuid;
  END IF;
  RETURN NULL;
END $$;
REVOKE ALL ON FUNCTION public.email_copy_recipient(text, text, jsonb, jsonb) FROM public, anon, authenticated;

-- Asks the backend to email one row. It carries only the row id; a failure never undoes the write.
CREATE FUNCTION public.email_notify() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE cfg public.push_config; o jsonb; who uuid; src text := TG_ARGV[0];
BEGIN
  BEGIN
    IF TG_OP = 'UPDATE' THEN o := to_jsonb(OLD); END IF;
    who := public.email_copy_recipient(src, TG_OP, to_jsonb(NEW), o);
    IF who IS NULL THEN RETURN NULL; END IF;
    SELECT * INTO cfg FROM public.push_config LIMIT 1;
    IF NOT FOUND THEN RETURN NULL; END IF;
    PERFORM net.http_post(
      url := cfg.email_function_url,
      body := jsonb_build_object('source', src, 'id', NEW.id),
      headers := jsonb_build_object('Content-Type', 'application/json', 'x-push-token', cfg.dispatch_token),
      timeout_milliseconds := 8000);
  EXCEPTION WHEN OTHERS THEN NULL;
  END;
  RETURN NULL;
END $$;
REVOKE ALL ON FUNCTION public.email_notify() FROM public, anon, authenticated;

CREATE TRIGGER email_worker_notifications AFTER INSERT OR UPDATE ON public.worker_notifications FOR EACH ROW EXECUTE FUNCTION public.email_notify('task');
CREATE TRIGGER email_quote_notifications AFTER INSERT OR UPDATE ON public.quote_notifications FOR EACH ROW EXECUTE FUNCTION public.email_notify('quote');
CREATE TRIGGER email_direct_messages AFTER INSERT ON public.direct_messages FOR EACH ROW EXECUTE FUNCTION public.email_notify('direct');
CREATE TRIGGER email_support_ticket_replies AFTER INSERT ON public.support_ticket_replies FOR EACH ROW EXECUTE FUNCTION public.email_notify('support');