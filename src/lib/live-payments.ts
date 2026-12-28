import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';

/** The server's own reason for refusing, such as the payment lock; null when it gave none. */
async function refusal(error: unknown): Promise<string | null> {
  const response = (error as { context?: unknown } | null)?.context;
  if (!(response instanceof Response)) return null;
  const body = await response.json().catch(() => null);
  return typeof body?.error === 'string' ? body.error : null;
}

/** Account-tagged checkout; never fall back to the untagged public product page. The server decides whether this account may buy. */
export async function startClientProCheckout(): Promise<string | null> {
  try {
    const { data, error } = await supabase.functions.invoke('whop-checkout', { body: { kind: 'pro', app_origin: window.location.origin } });
    if (error) { toast.error(await refusal(error) ?? 'Could not start your Client Pro checkout. Please try again.'); return null; }
    if (typeof data?.url !== 'string') throw new Error('Checkout unavailable');
    const url = new URL(data.url);
    if (url.protocol !== 'https:' || !(url.hostname === 'whop.com' || url.hostname.endsWith('.whop.com'))) throw new Error('Invalid checkout destination');
    return url.href;
  } catch { toast.error('Could not start your Client Pro checkout. Please try again.'); return null; }
}
