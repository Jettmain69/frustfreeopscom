import { Check, Lock, Minus } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { CLIENT_PLAN_COMPARISON, PLAN_OUTLINE, PRO_PRICE_LABEL } from "@/lib/plans";
import type { PlanOutlineItem } from "@/lib/plans";
import { PRO_PROMOTION } from "@/lib/pro-promotion";
import { useProPromotionActive } from "@/hooks/use-pro-promotion";

/** Read-only outline of every plan. Locked plans are previews of upcoming features and cannot be bought. */
export function PlansOutline({ className = "", current, exclude = [] }: { className?: string; current?: string; exclude?: PlanOutlineItem["key"][] }) {
  return <ul className={`grid gap-4 sm:grid-cols-2 lg:grid-cols-3 ${className}`}>{PLAN_OUTLINE.filter(plan => !exclude.includes(plan.key)).map(plan => <li key={plan.key} aria-disabled={plan.locked || undefined} className={`flex flex-col rounded-lg border p-5 ${plan.locked ? "soon-glow select-none border-dashed border-border bg-muted/40 opacity-70" : plan.key === "client-pro" ? "border-primary bg-card" : "border-border bg-card"}`}>
    <div className="flex items-center justify-between gap-2">
      <p className="text-xs font-semibold uppercase text-muted-foreground">{plan.audience}</p>
      {plan.locked ? <Badge variant="outline" className="gap-1"><Lock className="h-3 w-3" aria-hidden="true" />Coming Soon</Badge> : current === plan.key ? <Badge>Your plan</Badge> : null}
    </div>
    <h3 className={`mt-2 text-lg font-semibold ${plan.locked ? "text-muted-foreground" : ""}`}>{plan.name}</h3>
    <p className={`mt-1 text-sm font-medium ${plan.locked ? "text-muted-foreground" : "text-foreground"}`}>{plan.price}</p>
    <ul className="mt-4 space-y-2 text-sm">{plan.features.map(feature => <li key={feature.text} className="flex items-start gap-2 text-muted-foreground">
      {plan.locked ? <Lock className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" /> : <Check className={`mt-0.5 h-4 w-4 shrink-0 ${feature.soon ? "" : "text-primary"}`} aria-hidden="true" />}
      <span className={!plan.locked && !feature.soon ? "text-foreground" : ""}>{feature.text}{feature.soon && <Badge variant="outline" className="soon-glow ml-2 px-1.5 py-0 text-[10px]">Soon</Badge>}</span>
    </li>)}</ul>
  </li>)}</ul>;
}

/** Client Free next to Client Pro, feature by feature, with what each Pro extra means underneath. */
export function ClientPlanComparison({ className = "" }: { className?: string }) {
  const promotionActive = useProPromotionActive();
  const extras = CLIENT_PLAN_COMPARISON.filter(row => !row.free);
  const mark = (included: boolean, label: string) => included
    ? <Check className="mx-auto h-5 w-5 text-primary" aria-label={`Included in ${label}`} />
    : <Minus className="mx-auto h-5 w-5 text-muted-foreground/60" aria-label={`Not included in ${label}`} />;
  return <div className={className}>
    <div className="overflow-x-auto rounded-lg border border-border bg-card">
      <table className="w-full min-w-[34rem] text-left text-sm">
        <caption className="sr-only">Client Free compared with Client Pro</caption>
        <thead><tr className="border-b border-border align-top">
          <th scope="col" className="px-4 py-4 font-medium text-muted-foreground">Features</th>
          <th scope="col" className="w-40 px-4 py-4 text-center"><span className="block text-base font-semibold">Normal Client</span><span className="mt-1 block text-sm font-medium text-muted-foreground">Free</span></th>
          <th scope="col" className="w-48 bg-primary/5 px-4 py-4 text-center"><span className="block text-base font-semibold text-primary">Pro Client</span><span className="mt-1 block text-sm font-medium">{PRO_PRICE_LABEL}</span>
            {promotionActive && <span className="mt-1 block text-xs font-normal text-muted-foreground">Use {PRO_PROMOTION.code}: US${PRO_PROMOTION.amountUsd}/month for {PRO_PROMOTION.discountedMonths} months, then US${PRO_PROMOTION.renewalAmountUsd}/month. Redeem by {PRO_PROMOTION.expiryLabel}. Once per customer; check the discount before paying. Applicable taxes may be added.</span>}</th>
        </tr></thead>
        <tbody className="divide-y divide-border">{CLIENT_PLAN_COMPARISON.map(row => <tr key={row.feature}>
          <th scope="row" className="px-4 py-3 font-medium">{row.feature}{row.soon && <Badge variant="outline" className="soon-glow ml-2 px-1.5 py-0 text-[10px]">Soon</Badge>}</th>
          <td className="px-4 py-3">{mark(row.free, "Client Free")}</td>
          <td className="bg-primary/5 px-4 py-3">{mark(true, "Client Pro")}</td>
        </tr>)}</tbody>
      </table>
    </div>
    <h3 className="mt-8 text-lg font-semibold">What Pro adds</h3>
    <dl className="mt-4 grid gap-4 sm:grid-cols-2">{extras.map(row => <div key={row.feature} className="rounded-lg border border-border bg-card p-4">
      <dt className="font-medium">{row.feature}{row.soon && <Badge variant="outline" className="soon-glow ml-2 px-1.5 py-0 text-[10px]">Soon</Badge>}</dt>
      <dd className="mt-1 text-sm leading-6 text-muted-foreground">{row.detail}</dd>
    </div>)}</dl>
    <p className="mt-4 text-xs text-muted-foreground">Find these Pro benefits in Client Tools and Quotations.</p>
  </div>;
}
