import { Medal } from "lucide-react";
import { cn } from "@/lib/utils";
import { useIsFoundingMember } from "@/hooks/use-community-stats";
import { FOUNDING_BADGE_NOTE } from "@/lib/founding";

/** Outlined gold marker for the first members. Deliberately unlike the filled Pro tag and the identity-verified badge: it verifies nothing. */
export function FoundingBadge({ userId, className }: { userId: string | null | undefined; className?: string }) {
  if (!useIsFoundingMember(userId)) return null;
  return <span title={FOUNDING_BADGE_NOTE} className={cn("inline-flex shrink-0 items-center gap-1 rounded-sm border border-primary/60 px-2 py-0.5 text-xs font-semibold text-primary", className)}><Medal className="h-3 w-3" aria-hidden="true" />Founding Member</span>;
}
