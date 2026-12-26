REVOKE ALL ON TABLE public.whop_production_control,public.whop_legacy_profiles,public.whop_event_receipts,public.whop_payment_references,public.whop_financial_holds,public.whop_financial_hold_events FROM PUBLIC,anon,authenticated;
REVOKE ALL ON TABLE public.whop_financial_hold_events FROM service_role;
GRANT SELECT,INSERT ON public.whop_financial_hold_events TO service_role;