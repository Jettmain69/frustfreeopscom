import { useEffect, useState } from 'react';
import { ArrowRight, TicketPercent } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { PRO_PROMOTION, isProPromotionActive } from '@/lib/pro-promotion';

/** The BETA49 offer, shown only to signed-in Free clients on their dashboard until the offer ends. */
export function HomeProPromotion() {
  const [active, setActive] = useState(() => isProPromotionActive());

  useEffect(() => {
    let timer: number;
    const check = () => {
      window.clearTimeout(timer);
      setActive(isProPromotionActive());
      const remaining = Date.parse(PRO_PROMOTION.endsAt) - Date.now();
      if (remaining > 0) timer = window.setTimeout(check, Math.min(remaining, 86400000));
    };
    check();
    window.addEventListener('focus', check);
    document.addEventListener('visibilitychange', check);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('focus', check);
      document.removeEventListener('visibilitychange', check);
    };
  }, []);

  if (!active) return null;
  return <section aria-labelledby="pro-promo-heading" className="mb-6 rounded-lg border border-primary/30 bg-primary/10">
    <div className="flex flex-col items-start gap-5 px-5 py-6 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex min-w-0 items-start gap-3">
        <TicketPercent aria-hidden="true" className="mt-1 h-6 w-6 shrink-0 text-primary" />
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase text-primary">Limited-time beta offer · Client Pro</p>
          <h2 id="pro-promo-heading" className="mt-1 text-xl font-semibold">${PRO_PROMOTION.amountUsd}/month for your first {PRO_PROMOTION.discountedMonths} months</h2>
          <p className="mt-2 text-sm text-foreground">Enter <code className="font-bold text-primary">{PRO_PROMOTION.code}</code> at checkout. Then ${PRO_PROMOTION.renewalAmountUsd}/month.</p>
          <p className="mt-1 text-xs text-muted-foreground">Offer ends January 1, 2027 at 10:19 UTC. Regular price: $97/month.</p>
        </div>
      </div>
      <Button asChild className="shrink-0"><Link to="/settings#plan">Get Client Pro <ArrowRight className="h-4 w-4" /></Link></Button>
    </div>
  </section>;
}