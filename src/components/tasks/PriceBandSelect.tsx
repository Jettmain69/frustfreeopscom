import { Lock } from "lucide-react";
import { ProTag } from "@/components/ProTag";
import { Link } from "react-router-dom";
import { useAuth } from "@/contexts/auth-context";
import { PRICE_BANDS, canUsePriceBands } from "@/lib/tasks";
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from "@/components/ui/select";

const TIERS = [...new Set(PRICE_BANDS.map(band => band.tier))];

/** Price-range picker, grouped by tier name. Pro only: other members see it locked. An empty value means every price. */
export function PriceBandSelect({ id, value, onChange, anyLabel = "Any price" }: { id?: string; value: string; onChange: (key: string) => void; anyLabel?: string }) {
  const { profile, role } = useAuth();
  if (!canUsePriceBands(profile?.plan)) return (
    <div id={id} role="group" aria-label="Price range, available on Pro" className="flex h-10 w-full items-center gap-2 rounded-md border border-input bg-muted px-3 text-sm text-muted-foreground">
      <Lock className="h-4 w-4 shrink-0" aria-hidden="true" /><span className="truncate">Locked</span><ProTag />
      {role === "client" && <Link to="/settings#plan" className="ml-auto shrink-0 text-xs font-medium text-primary hover:underline">View Pro</Link>}
    </div>
  );
  return (
    <Select value={PRICE_BANDS.some(band => band.key === value) ? value : "any"} onValueChange={v => onChange(v === "any" ? "" : v)}>
      <SelectTrigger id={id}><SelectValue /></SelectTrigger>
      <SelectContent>
        <SelectItem value="any">{anyLabel}</SelectItem>
        {TIERS.map(tier => <SelectGroup key={tier}><SelectLabel>{tier}</SelectLabel>
          {PRICE_BANDS.filter(band => band.tier === tier).map(band => <SelectItem key={band.key} value={band.key}>{band.range} · {band.tier}</SelectItem>)}
        </SelectGroup>)}
      </SelectContent>
    </Select>
  );
}
