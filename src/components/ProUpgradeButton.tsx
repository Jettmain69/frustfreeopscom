import { useState } from 'react';
import { ArrowUpRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { PRO_CHECKOUT_URL } from '@/lib/pro-upsell';
import { startWhopCheckout } from '@/lib/checkout';

export function ProUpgradeButton({ onCheckout }: { onCheckout?: () => void }) {
  const [busy, setBusy] = useState(false);
  if (!PRO_CHECKOUT_URL) return <Button disabled>Go Pro<ArrowUpRight className="h-4 w-4" /></Button>;
  const go = async () => {
    setBusy(true); onCheckout?.();
    // Tagged checkout lets the payment webhook upgrade this account automatically; fall back to the plain link.
    const url = await startWhopCheckout({ kind: 'pro' }).catch(() => PRO_CHECKOUT_URL as string);
    setBusy(false);
    window.open(url, '_blank', 'noopener,noreferrer');
  };
  return <Button disabled={busy} onClick={() => void go()}>{busy ? 'Opening…' : 'Go Pro'}<ArrowUpRight className="h-4 w-4" /></Button>;
}
