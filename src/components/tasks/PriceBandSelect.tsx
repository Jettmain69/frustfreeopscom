import { PRICE_BANDS, openPriceBand } from "@/lib/tasks";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

/** Price-range picker, open to every plan. Ranges marked `soon` are listed with a glowing Soon tag and cannot be picked. An empty value means every price. */
export function PriceBandSelect({ id, value, onChange, anyLabel = "Any price" }: { id?: string; value: string; onChange: (key: string) => void; anyLabel?: string }) {
  return (
    <Select value={openPriceBand(value) ? value : "any"} onValueChange={v => onChange(v === "any" ? "" : v)}>
      <SelectTrigger id={id}><SelectValue /></SelectTrigger>
      <SelectContent>
        <SelectItem value="any">{anyLabel}</SelectItem>
        {PRICE_BANDS.map(band => <SelectItem key={band.key} value={band.key} disabled={band.soon} className="data-[disabled]:opacity-100">
          <span className="flex items-center gap-2"><span className={band.soon ? "text-muted-foreground" : ""}>{band.range}</span>{band.soon && <Badge variant="outline" className="soon-glow px-1.5 py-0 text-[10px]">Soon</Badge>}</span>
        </SelectItem>)}
      </SelectContent>
    </Select>
  );
}
