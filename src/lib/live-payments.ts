import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import { isProPromotionActive, PRO_PROMOTION } from './pro-promotion';

/** The server's own reason for refusing, such as the payment lock; null when it gave none. */
async function refusal(error: unknown): Promise<string | null> {
  const response = (error as { context?: unknown } | null)?.context;
  if (!(response instanceof Response)) return null;
  const body = await response.json().catch(() => null);
  return typeof body?.error === 'string' ? body.error : null;
}

/** Account-tagged checkout; never fall back to the untagged public product page. The server decides whether this account may buy. */
export async function startClientProCheckout(): Promise<string | null> {
  const promotional = isProPromotionActive();
  const consent = promotional ? 'ffo49_hosted_49_three_then_97' : 'standard_97_usd_monthly';
  const terms = promotional
    ? `${PRO_PROMOTION.code} is prefilled for Client Pro: US$49/month for the first 3 billing cycles, then US$97/month from the fourth until cancelled. Available to new and returning clients, once per customer, through ${PRO_PROMOTION.expiryLabel}. Whop may localise prices and add taxes. IMPORTANT: removing the code, or Whop rejecting it, shows the standard US$97 monthly base price. Check that the discount is applied before paying. Continue to Whop checkout?`
    : 'Standard Client Pro renews at a US$97 monthly base price until cancelled. Whop may localise the price and add taxes. Continue at the standard price?';
  if (!window.confirm(terms)) return null;
  try {
    const { data, error } = await supabase.functions.invoke('whop-checkout', { body: { kind: 'pro', consent, app_origin: window.location.origin } });
    if (error) { toast.error(await refusal(error) ?? 'Could not start your Client Pro checkout. Please try again.'); return null; }
    if (typeof data?.url !== 'string') throw new Error('Checkout unavailable');
    const url = new URL(data.url);
    if (url.protocol !== 'https:' || !(url.hostname === 'whop.com' || url.hostname.endsWith('.whop.com'))) throw new Error('Invalid checkout destination');
    if (promotional && url.searchParams.get('promoCode') !== PRO_PROMOTION.code) throw new Error('Promotional checkout unavailable');
    return url.href;
  } catch { toast.error('Could not start your Client Pro checkout. Please try again.'); return null; }
}
