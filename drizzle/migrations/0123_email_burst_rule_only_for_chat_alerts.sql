CREATE OR REPLACE FUNCTION public.email_copy_recipient(_src text, _op text, _new jsonb, _old jsonb) RETURNS uuid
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
      -- Only a repeat of the same chat alert is merged into the email already sent; any other change is always emailed.
      IF _old->>'read_at' IS NULL
        AND (_old->>'kind') IS NOT DISTINCT FROM (_new->>'kind')
        AND COALESCE(_new->>'kind', '') ~* '(message|reply)'
        AND (_old->>'created_at')::timestamptz > now() - public.email_refire_window() THEN RETURN NULL; END IF;
    END IF;
    RETURN (_new->>(CASE WHEN _src = 'task' THEN 'worker_id' ELSE 'user_id' END))::uuid;
  END IF;
  RETURN NULL;
END $$;