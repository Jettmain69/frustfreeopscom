import { Lock } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { HIGH_VALUE_COMING_SOON } from "@/lib/task-lifecycle";
import { roadmapFor } from "@/lib/explorer";

/** Shown wherever a task would enter the scheduled / high-value flow while it is switched off. */
export function HighValueComingSoon({ className = "" }: { className?: string }) {
  return <div role="status" className={`soon-glow rounded-md border border-dashed border-border bg-muted/40 p-4 ${className}`}>
    <Badge variant="outline" className="gap-1"><Lock className="h-3 w-3" aria-hidden="true" />Coming Soon</Badge>
    <p className="mt-2 text-sm text-muted-foreground">{HIGH_VALUE_COMING_SOON}</p>
  </div>;
}

/** Compact locked preview of what is launching next for the signed-in member's role; nothing here is clickable. */
export function ComingSoonRoadmap({ highValueEnabled, role }: { highValueEnabled: boolean; role: "client" | "worker" | null | undefined }) {
  const items = roadmapFor(role, highValueEnabled);
  if (!items.length) return null;
  return <aside aria-labelledby="coming-soon-heading" className="soon-glow w-full shrink-0 select-none rounded-lg border border-dashed border-border bg-muted/40 p-4 lg:w-72">
    <h2 id="coming-soon-heading" className="flex items-center gap-1.5 text-xs font-semibold uppercase text-muted-foreground"><Lock className="h-3.5 w-3.5" aria-hidden="true" />Coming Soon</h2>
    <ul className="mt-2 space-y-2">{items.map(item => <li key={item.key} aria-disabled="true" className="opacity-80">
      <p className="text-sm font-semibold text-muted-foreground">{item.title}</p>
      <p className="mt-0.5 text-xs leading-5 text-muted-foreground">{item.body}</p>
    </li>)}</ul>
  </aside>;
}
