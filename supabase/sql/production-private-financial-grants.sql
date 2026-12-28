REVOKE ALL ON public.whop_webhook_inbox,public.dispute_settlements,public.dispute_settlement_events FROM PUBLIC,anon,authenticated;
REVOKE ALL ON public.whop_webhook_inbox FROM service_role;
GRANT SELECT,INSERT ON public.whop_webhook_inbox TO service_role;
REVOKE ALL ON public.dispute_settlements FROM service_role;
GRANT SELECT,INSERT,UPDATE ON public.dispute_settlements TO service_role;
REVOKE ALL ON public.dispute_settlement_events FROM service_role;
GRANT SELECT,INSERT ON public.dispute_settlement_events TO service_role;
