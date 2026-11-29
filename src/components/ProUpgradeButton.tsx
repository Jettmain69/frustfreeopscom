import { ArrowUpRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { PRO_CHECKOUT_URL } from '@/lib/pro-upsell';

export function ProUpgradeButton({ onCheckout }: { onCheckout?: () => void }) {
  return PRO_CHECKOUT_URL
    ? <Button asChild><a href={PRO_CHECKOUT_URL} target="_blank" rel="noopener noreferrer" onClick={onCheckout}>Go Pro<ArrowUpRight className="h-4 w-4" /></a></Button>
    : <Button disabled>Go Pro<ArrowUpRight className="h-4 w-4" /></Button>;
}