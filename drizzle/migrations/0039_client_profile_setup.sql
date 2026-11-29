ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS business_name text, ADD COLUMN IF NOT EXISTS typical_needs text;
CREATE INDEX IF NOT EXISTS suggestions_user_id_idx ON public.suggestions(user_id);
CREATE FUNCTION public.save_client_profile(_business_name text, _typical_needs text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE uid uuid := (select auth.uid());
BEGIN
  IF uid IS NULL OR NOT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id=uid AND role='client') THEN RAISE EXCEPTION 'Clients only'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE user_id=uid AND identity_verification_status='verified') THEN RAISE EXCEPTION 'Verify your identity first'; END IF;
  IF char_length(btrim(coalesce(_business_name,''))) NOT BETWEEN 2 AND 120 THEN RAISE EXCEPTION 'Business name must be 2-120 characters'; END IF;
  IF char_length(btrim(coalesce(_typical_needs,''))) NOT BETWEEN 3 AND 1000 THEN RAISE EXCEPTION 'Describe what you usually need (3-1000 characters)'; END IF;
  UPDATE public.profiles SET business_name=btrim(_business_name), typical_needs=btrim(_typical_needs) WHERE user_id=uid;
END $$;
REVOKE EXECUTE ON FUNCTION public.save_client_profile(text,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.save_client_profile(text,text) TO authenticated, service_role;