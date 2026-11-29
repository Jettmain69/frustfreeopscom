ALTER TABLE public.profiles ADD COLUMN pro_upsell_last_shown_at timestamptz, ADD COLUMN pro_upsell_last_dismissed_at timestamptz, ADD COLUMN pro_upsell_day date, ADD COLUMN pro_upsell_daily_count integer NOT NULL DEFAULT 0;
CREATE OR REPLACE FUNCTION public.claim_pro_upsell() RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE p public.profiles; t timestamptz := now(); d date := (now() AT TIME ZONE 'UTC')::date;
BEGIN
 IF (SELECT auth.uid()) IS NULL THEN RAISE EXCEPTION 'Sign in first'; END IF;
 SELECT * INTO p FROM public.profiles WHERE user_id=(SELECT auth.uid()) FOR UPDATE;
 IF NOT FOUND OR p.plan='pro' THEN RETURN false; END IF;
 IF p.pro_upsell_last_shown_at > t-interval '12 hours' OR p.pro_upsell_last_dismissed_at > t-interval '12 hours' OR (p.pro_upsell_day=d AND p.pro_upsell_daily_count>=2) THEN RETURN false; END IF;
 UPDATE public.profiles SET pro_upsell_last_shown_at=t, pro_upsell_day=d, pro_upsell_daily_count=CASE WHEN pro_upsell_day=d THEN pro_upsell_daily_count+1 ELSE 1 END WHERE user_id=(SELECT auth.uid());
 RETURN true;
END $$;
CREATE OR REPLACE FUNCTION public.dismiss_pro_upsell() RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF (SELECT auth.uid()) IS NULL THEN RAISE EXCEPTION 'Sign in first'; END IF;
 UPDATE public.profiles SET pro_upsell_last_dismissed_at=now() WHERE user_id=(SELECT auth.uid()) AND pro_upsell_last_shown_at IS NOT NULL;
END $$;
REVOKE ALL ON FUNCTION public.claim_pro_upsell(), public.dismiss_pro_upsell() FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.claim_pro_upsell(), public.dismiss_pro_upsell() TO authenticated,service_role;