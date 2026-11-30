// Single switch for Whop testing vs live. Change to 'live' (and the matching
// SQL function public.whop_mode() and src/lib/payouts.ts WHOP_MODE) when going live.
export const WHOP_MODE: 'sandbox' | 'live' = 'sandbox'
export const WHOP_API_BASE = WHOP_MODE === 'sandbox' ? 'https://sandbox-api.whop.com/api/v1' : 'https://api.whop.com/api/v1'
