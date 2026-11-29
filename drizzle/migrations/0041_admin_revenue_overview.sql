CREATE FUNCTION public.admin_revenue_overview() RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE n timestamptz := now(); r jsonb := '{}'::jsonb; k text; s timestamptz;
BEGIN
  IF NOT public.is_admin() THEN RAISE EXCEPTION 'Admins only'; END IF;
  FOREACH k IN ARRAY ARRAY['today','week','month','year','all'] LOOP
    s := CASE k WHEN 'today' THEN date_trunc('day', n AT TIME ZONE 'UTC') AT TIME ZONE 'UTC'
                WHEN 'week' THEN date_trunc('week', n AT TIME ZONE 'UTC') AT TIME ZONE 'UTC'
                WHEN 'month' THEN date_trunc('month', n AT TIME ZONE 'UTC') AT TIME ZONE 'UTC'
                WHEN 'year' THEN date_trunc('year', n AT TIME ZONE 'UTC') AT TIME ZONE 'UTC'
                ELSE '-infinity'::timestamptz END;
    r := r || jsonb_build_object(k, jsonb_build_object(
      'commission', coalesce((SELECT sum(platform_fee) FROM public.tasks WHERE paid_at IS NOT NULL AND paid_at >= s), 0),
      'paid_out', coalesce((SELECT sum(amount) FROM public.payout_requests WHERE status='completed' AND completed_at >= s), 0)));
  END LOOP;
  RETURN r || jsonb_build_object('escrow', coalesce((SELECT sum(coalesce(approved_price, price)) FROM public.tasks
    WHERE paid_at IS NOT NULL AND status IN ('open','locked','submitted','disputed')), 0));
END $$;
REVOKE EXECUTE ON FUNCTION public.admin_revenue_overview() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_revenue_overview() TO authenticated, service_role;