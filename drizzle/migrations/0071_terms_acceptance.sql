ALTER TABLE public.profiles ADD COLUMN terms_accepted_at timestamptz;
COMMENT ON COLUMN public.profiles.terms_accepted_at IS 'When the member accepted the Terms of Service in the sign-in popup; written only by accept_terms().';

CREATE OR REPLACE FUNCTION public.accept_terms()
RETURNS timestamptz
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $$
DECLARE accepted timestamptz;
BEGIN
  IF (select auth.uid()) IS NULL THEN RAISE EXCEPTION 'Sign in to accept the terms'; END IF;
  UPDATE public.profiles SET terms_accepted_at = coalesce(terms_accepted_at, now())
   WHERE user_id = (select auth.uid()) RETURNING terms_accepted_at INTO accepted;
  IF NOT FOUND THEN RAISE EXCEPTION 'Profile not found'; END IF;
  RETURN accepted;
END $$;

REVOKE EXECUTE ON FUNCTION public.accept_terms() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.accept_terms() TO authenticated, service_role;