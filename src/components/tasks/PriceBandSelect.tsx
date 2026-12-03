import { PRICE_BANDS } from "@/lib/tasks";
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from "@/components/ui/select";

const TIERS = [...new Set(PRICE_BANDS.map(band => band.tier))];

/** The six price ranges, grouped under Normal, Advanced and Elite Projects. `value` is a band key, or "" for every price. */
export function PriceBandSelect({ id, value, onChange, anyLabel = "Any price" }: { id?: string; value: string; onChange: (key: string) => void; anyLabel?: string }) {
  return (
    <Select value={PRICE_BANDS.some(band => band.key === value) ? value : "any"} onValueChange={v => onChange(v === "any" ? "" : v)}>
      <SelectTrigger id={id}><SelectValue /></SelectTrigger>
      <SelectContent>
        <SelectItem value="any">{anyLabel}</SelectItem>
        {TIERS.map(tier => <SelectGroup key={tier}>
          <SelectLabel>{tier}</SelectLabel>
          {PRICE_BANDS.filter(band => band.tier === tier).map(band => <SelectItem key={band.key} value={band.key}>{band.range} · {band.tier}</SelectItem>)}
        </SelectGroup>)}
      </SelectContent>
    </Select>
  );
}
