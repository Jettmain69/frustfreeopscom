-- Table access is exactly what is granted here: visitors nothing, members only the badge columns.
REVOKE ALL ON public.founding_members, public.founding_settings, public.community_exclusions FROM PUBLIC, anon, authenticated;
GRANT SELECT (user_id, role, awarded_at, revoked_at) ON public.founding_members TO authenticated;

-- The only place a membership is created. The settings row lock makes awards queue up one at a time,
-- so two people can never take the same last place and a cap can never be exceeded.
CREATE OR REPLACE FUNCTION public.try_award_founding(_user uuid) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE s public.founding_settings; c jsonb; r public.app_role; cap integer; used integer;
BEGIN
  IF _user IS NULL THEN RETURN false; END IF;
  -- Cheap exits first, so finished campaigns and existing members never queue on the lock.
  IF EXISTS (SELECT 1 FROM public.founding_members m WHERE m.user_id = _user)
    OR NOT EXISTS (SELECT 1 FROM public.founding_settings x WHERE x.enabled AND x.completed_at IS NULL) THEN RETURN false; END IF;
  SELECT * INTO s FROM public.founding_settings FOR UPDATE;
  IF NOT FOUND OR NOT s.enabled OR s.completed_at IS NOT NULL THEN RETURN false; END IF;
  IF EXISTS (SELECT 1 FROM public.founding_members m WHERE m.user_id = _user) THEN RETURN false; END IF;
  c := public.founding_check(_user);
  IF NOT (c->>'eligible')::boolean THEN RETURN false; END IF;
  r := (c->>'role')::public.app_role;
  cap := CASE WHEN r = 'client' THEN s.client_cap ELSE s.worker_cap END;
  SELECT count(*) INTO used FROM public.founding_members m WHERE m.role = r AND m.revoked_at IS NULL;
  IF used >= cap THEN RETURN false; END IF;
  INSERT INTO public.founding_members (user_id, role, seat, qualified_at)
  VALUES (_user, r, (SELECT coalesce(max(m.seat), 0) + 1 FROM public.founding_members m WHERE m.role = r), (c->>'qualified_at')::timestamptz);
  PERFORM public.founding_close_if_full();
  RETURN true;
END $$;

REVOKE ALL ON FUNCTION public.try_award_founding(uuid) FROM PUBLIC, anon, authenticated;
