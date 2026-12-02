import { Check, Lock } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { PLAN_OUTLINE } from "@/lib/plans";

/** Read-only outline of every plan. Locked plans are previews of upcoming features and cannot be bought. */
export function PlansOutline({ className = "", current }: { className?: string; current?: string }) {
  return <ul className={`grid gap-4 sm:grid-cols-2 lg:grid-cols-3 ${className}`}>{PLAN_OUTLINE.map(plan => <li key={plan.key} aria-disabled={plan.locked || undefined} className={`flex flex-col rounded-lg border p-5 ${plan.locked ? "select-none border-dashed border-border bg-muted/40 opacity-70" : plan.key === "client-pro" ? "border-primary bg-card" : "border-border bg-card"}`}>
    <div className="flex items-center justify-between gap-2">
      <p className="text-xs font-semibold uppercase text-muted-foreground">{plan.audience}</p>
      {plan.locked ? <Badge variant="outline" className="gap-1"><Lock className="h-3 w-3" aria-hidden="true" />Coming Soon</Badge> : current === plan.key ? <Badge>Your plan</Badge> : null}
    </div>
    <h3 className={`mt-2 text-lg font-semibold ${plan.locked ? "text-muted-foreground" : ""}`}>{plan.name}</h3>
    <p className={`mt-1 text-sm font-medium ${plan.locked ? "text-muted-foreground" : "text-foreground"}`}>{plan.price}</p>
    <ul className="mt-4 space-y-2 text-sm">{plan.features.map(feature => <li key={feature.text} className="flex items-start gap-2 text-muted-foreground">
      {plan.locked ? <Lock className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" /> : <Check className={`mt-0.5 h-4 w-4 shrink-0 ${feature.soon ? "" : "text-primary"}`} aria-hidden="true" />}
      <span className={!plan.locked && !feature.soon ? "text-foreground" : ""}>{feature.text}{feature.soon && <Badge variant="outline" className="ml-2 px-1.5 py-0 text-[10px]">Soon</Badge>}</span>
    </li>)}</ul>
  </li>)}</ul>;
}
