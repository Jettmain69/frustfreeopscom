import { Lock } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { HIGH_VALUE_COMING_SOON } from "@/lib/task-lifecycle";

/** Shown wherever a task would enter the scheduled / high-value flow while it is switched off. */
export function HighValueComingSoon({ className = "" }: { className?: string }) {
  return <div role="status" className={`rounded-md border border-dashed border-border bg-muted/40 p-4 ${className}`}>
    <Badge variant="outline" className="gap-1"><Lock className="h-3 w-3" aria-hidden="true" />Coming Soon</Badge>
    <p className="mt-2 text-sm text-muted-foreground">{HIGH_VALUE_COMING_SOON}</p>
  </div>;
}

const ROADMAP = [
  { key: "high-value", title: "High-Value Projects", body: "Projects of $400 and above, starting with a call to agree the budget." },
  { key: "managed-hiring", title: "Managed Hiring", body: "We find and manage the right people for your larger projects." },
];

/** Locked preview of what is launching next; nothing here is clickable. */
export function ComingSoonRoadmap({ highValueEnabled }: { highValueEnabled: boolean }) {
  const items = ROADMAP.filter(item => item.key !== "high-value" || !highValueEnabled);
  return <section className="mt-8" aria-labelledby="coming-soon-heading">
    <h2 id="coming-soon-heading" className="text-sm font-semibold uppercase text-muted-foreground">Coming Soon</h2>
    <ul className="mt-3 grid gap-3 sm:grid-cols-2">{items.map(item => <li key={item.key} aria-disabled="true" className="select-none rounded-lg border border-dashed border-border bg-muted/40 p-4 opacity-70">
      <div className="flex items-center justify-between gap-2"><p className="font-semibold text-muted-foreground">{item.title}</p><Lock className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" /></div>
      <p className="mt-1 text-sm text-muted-foreground">{item.body}</p>
    </li>)}</ul>
  </section>;
}
