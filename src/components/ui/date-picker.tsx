import { format, isValid, parse } from "date-fns";
import { CalendarIcon, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

/** Dates travel as local "yyyy-MM-dd" strings ("" for none), so they fit URL params and form state. */
const toDate = (value: string | undefined) => { if (!value) return undefined; const d = parse(value, "yyyy-MM-dd", new Date()); return isValid(d) ? d : undefined; };
const toValue = (date: Date | undefined) => (date ? format(date, "yyyy-MM-dd") : "");
const triggerClass = "w-full justify-start gap-2 text-left font-normal";

/** One calendar for a flexible range: pick the first day, then the last. */
export function DateRangePicker({ id, from, to, onChange, placeholder = "Any date", minDate }: { id?: string; from: string; to: string; onChange: (from: string, to: string) => void; placeholder?: string; minDate?: Date }) {
  const [start, end] = [toDate(from), toDate(to)];
  const label = start && end ? `${format(start, "MMM d")} – ${format(end, "MMM d, yyyy")}` : start ? `From ${format(start, "MMM d, yyyy")}` : end ? `Until ${format(end, "MMM d, yyyy")}` : placeholder;
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button id={id} type="button" variant="outline" className={cn(triggerClass, !start && !end && "text-muted-foreground")}><CalendarIcon className="h-4 w-4 shrink-0" aria-hidden="true" /><span className="truncate">{label}</span></Button>
      </PopoverTrigger>
      <PopoverContent className="w-auto p-0" align="start">
        <Calendar mode="range" selected={{ from: start, to: end }} defaultMonth={start ?? end} disabled={minDate ? { before: minDate } : undefined} onSelect={range => onChange(toValue(range?.from), toValue(range?.to))} initialFocus className={cn("p-3 pointer-events-auto")} classNames={{ day_range_middle: "aria-selected:bg-primary/15 aria-selected:text-foreground" }} />
        <div className="flex items-center justify-between gap-3 border-t border-border p-3">
          <p className="text-xs text-muted-foreground">Pick a first and a last day.</p>
          <Button type="button" size="sm" variant="ghost" disabled={!start && !end} onClick={() => onChange("", "")}><X className="h-4 w-4" aria-hidden="true" />Clear dates</Button>
        </div>
      </PopoverContent>
    </Popover>
  );
}

export function DatePicker({ id, value, onChange, placeholder = "Pick a date", minDate }: { id?: string; value: string; onChange: (value: string) => void; placeholder?: string; minDate?: Date }) {
  const date = toDate(value);
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button id={id} type="button" variant="outline" className={cn(triggerClass, !date && "text-muted-foreground")}><CalendarIcon className="h-4 w-4 shrink-0" aria-hidden="true" /><span className="truncate">{date ? format(date, "PPP") : placeholder}</span></Button>
      </PopoverTrigger>
      <PopoverContent className="w-auto p-0" align="start">
        <Calendar mode="single" selected={date} defaultMonth={date} disabled={minDate ? { before: minDate } : undefined} onSelect={d => onChange(toValue(d))} initialFocus className={cn("p-3 pointer-events-auto")} />
      </PopoverContent>
    </Popover>
  );
}
