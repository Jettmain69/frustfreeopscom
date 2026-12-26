import { startClientProCheckout } from '@/lib/live-payments';
import { useRef, useState } from 'react';
import { ArrowUpRight } from 'lucide-react';
import { Button } from '@/components/ui/button';

/** Uses the existing live plan with the signed-in buyer's account tag. */
export function ProUpgradeButton({ onCheckout }: { onCheckout?: () => void }) {
  const pending = useRef(false); const [busy, setBusy] = useState(false);
  const go = async () => {
    if (pending.current) return; pending.current = true; setBusy(true);
    try { const url = await startClientProCheckout(); if (url) { onCheckout?.(); window.location.assign(url); } }
    finally { pending.current = false; setBusy(false); }
  };
  return <Button disabled={busy} onClick={go}>{busy ? 'Opening checkout…' : 'Go Pro'}<ArrowUpRight className="h-4 w-4" /></Button>;
}
