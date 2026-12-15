DO $$ BEGIN
  IF to_regclass('public.platform_config') IS NOT NULL THEN
    UPDATE public.platform_config
    SET description = 'AI milestone plans for fixed-price tasks of any price'
    WHERE key = 'milestones_enabled';
  END IF;
END $$;

CREATE OR REPLACE FUNCTION public.milestone_eligible(_price numeric) RETURNS boolean LANGUAGE sql STABLE SET search_path TO '' AS $$
  SELECT _price IS NOT NULL AND _price > 0 AND public.feature_enabled('milestones_enabled') $$;