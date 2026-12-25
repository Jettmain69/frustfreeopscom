// Single switch for Whop testing vs live. Change to 'live' (and the matching
// SQL function public.whop_mode() and src/lib/payouts.ts WHOP_MODE) when going live.
export const WHOP_MODE: 'sandbox' | 'live' = 'live'
export const WHOP_API_BASE = 'https://api.whop.com/api/v1'
