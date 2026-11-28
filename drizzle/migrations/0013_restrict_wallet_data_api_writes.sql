REVOKE ALL ON public.earnings_ledger,public.payout_requests FROM anon,authenticated;
GRANT SELECT ON public.earnings_ledger,public.payout_requests TO authenticated;
REVOKE ALL ON public.wallet_commission_settings FROM anon,authenticated;
GRANT ALL ON public.earnings_ledger,public.payout_requests,public.wallet_commission_settings TO service_role;