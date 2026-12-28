import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
export async function requireLivePayments(): Promise<boolean> {
  const { data, error } = await supabase.rpc('live_money_enabled');
  if (!error && data === true) return true;
  toast.error('Live payments are paused pending founder approval of a controlled production test.');
  return false;
}

/** Account-tagged checkout; never fall back to the untagged public product page. */
export async function startClientProCheckout(): Promise<string | null> {
  if (!await requireLivePayments()) return null;
  if (!window.confirm('FFO49 is unavailable. Standard Client Pro renews monthly at a base price of $97 USD until cancelled. Whop may localize the price and add applicable taxes. Review the final amount and renewal terms on Whop before paying. Continue to standard checkout?')) return null;
  try {
    const { data, error } = await supabase.functions.invoke('whop-checkout', { body: { kind: 'pro', consent: 'standard_usd_97_monthly', app_origin: window.location.origin } });
    if (error || typeof data?.url !== 'string') throw new Error('Checkout unavailable');
    const url = new URL(data.url);
    if (url.protocol !== 'https:' || !(url.hostname === 'whop.com' || url.hostname.endsWith('.whop.com'))) throw new Error('Invalid checkout destination');
    return url.href;
  } catch { toast.error('Could not start your Client Pro checkout. Please try again.'); return null; }
}
