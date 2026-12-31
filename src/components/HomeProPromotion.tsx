import { ArrowRight, TicketPercent } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { PRO_PROMOTION } from '@/lib/pro-promotion';
import { useProPromotionActive } from '@/hooks/use-pro-promotion';

/** The FFO49 offer, shown only to signed-in Free clients on their dashboard until the offer ends. */
export function HomeProPromotion() {
  const active = useProPromotionActive();

  if (!active) return null;
  return <section aria-labelledby="pro-promo-heading" className="mb-6 rounded-lg border border-primary/30 bg-primary/10">
    <div className="flex flex-col items-start gap-5 px-5 py-6 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex min-w-0 items-start gap-3">
        <TicketPercent aria-hidden="true" className="mt-1 h-6 w-6 shrink-0 text-primary" />
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase text-primary">Limited-time beta offer · Client Pro</p>
          <h2 id="pro-promo-heading" className="mt-1 text-xl font-semibold">${PRO_PROMOTION.amountUsd}/month for your first {PRO_PROMOTION.discountedMonths} months</h2>
          <p className="mt-2 text-sm text-foreground">Use code {PRO_PROMOTION.code}, prefilled at checkout. Then US${PRO_PROMOTION.renewalAmountUsd}/month from month 4, until cancelled. Applicable taxes may be added.</p>
          <p className="mt-1 text-xs text-muted-foreground">Available to new and returning clients, once per customer. Check that the discount is applied before paying; a removed or rejected code shows full price.</p>
          <p className="mt-1 text-xs text-muted-foreground">Offer ends {PRO_PROMOTION.expiryLabel}.</p>
        </div>
      </div>
      <Button asChild className="shrink-0"><Link to="/upgrade">Get the offer <ArrowRight className="h-4 w-4" /></Link></Button>
    </div>
  </section>;
}