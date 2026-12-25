import { requireLivePayments } from '@/lib/live-payments';
import { ArrowUpRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { PRO_CHECKOUT_URL } from '@/lib/pro-upsell';

/** Opens the owner's Whop Pro page — the same link every Pro subscription button uses. */
export function ProUpgradeButton({ onCheckout }: { onCheckout?: () => void }) {
  if (!PRO_CHECKOUT_URL) return <Button disabled>Go Pro<ArrowUpRight className="h-4 w-4" /></Button>;
  const go = async () => { if (!await requireLivePayments()) return; onCheckout?.(); window.open(PRO_CHECKOUT_URL, '_blank', 'noopener,noreferrer'); };
  return <Button onClick={go}>Go Pro<ArrowUpRight className="h-4 w-4" /></Button>;
}
