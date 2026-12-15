import { useMemo, useState } from "react";
import { Check, ChevronsUpDown } from "lucide-react";
import { allTimeZones, zoneLabel } from "@/lib/timezones";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

/** Searchable dropdown of every timezone; the value is the IANA name the schedules store. */
export function TimezoneSelect({ id, value, onChange }: { id?: string; value: string; onChange: (zone: string) => void }) {
  const [open, setOpen] = useState(false);
  const zones = useMemo(() => allTimeZones(value).map(zone => ({ zone, label: zoneLabel(zone) })), [value]);
  return (
    <Popover open={open} onOpenChange={setOpen} modal>
      <PopoverTrigger asChild>
        <Button id={id} type="button" variant="outline" role="combobox" aria-expanded={open} className="w-full justify-between font-normal">
          <span className="truncate">{value ? zoneLabel(value) : "Choose a timezone"}</span>
          <ChevronsUpDown className="h-4 w-4 shrink-0 opacity-60" aria-hidden="true" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-[--radix-popover-trigger-width] min-w-72 p-0" align="start">
        <Command>
          <CommandInput placeholder="Search city, region or GMT offset" />
          <CommandList>
            <CommandEmpty>No timezone found.</CommandEmpty>
            <CommandGroup>
              {zones.map(({ zone, label }) => (
                <CommandItem key={zone} value={label} onSelect={() => { onChange(zone); setOpen(false); }}>
                  <Check className={cn("h-4 w-4", zone === value ? "opacity-100" : "opacity-0")} aria-hidden="true" />
                  {label}
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
