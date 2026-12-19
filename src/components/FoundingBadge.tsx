import { useState } from "react";
import { cn } from "@/lib/utils";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useIsFoundingMember } from "@/hooks/use-community-stats";
import { FOUNDING_BADGE_NOTE } from "@/lib/founding";
import { Laurel } from "@/components/founding/MembershipCard";

/** Outlined gold laurel for active founding memberships. Deliberately unlike the filled Pro tag and the identity-verified badge: it verifies nothing. */
export function FoundingBadge({ userId, className }: { userId: string | null | undefined; className?: string }) {
  const [open, setOpen] = useState(false);
  if (!useIsFoundingMember(userId)) return null;
  // The badge often sits inside a card that is itself a link: a click opens the note and never follows that link.
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button type="button" title={FOUNDING_BADGE_NOTE} onClick={e => { e.preventDefault(); e.stopPropagation(); setOpen(o => !o); }}
          className={cn("inline-flex shrink-0 items-center gap-1 rounded-sm border border-primary/60 px-2 py-0.5 text-xs font-semibold text-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary", className)}>
          <Laurel className="h-3.5 w-3.5" />Founding Member
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-64 text-sm" onClick={e => e.stopPropagation()}>{FOUNDING_BADGE_NOTE}</PopoverContent>
    </Popover>
  );
}
