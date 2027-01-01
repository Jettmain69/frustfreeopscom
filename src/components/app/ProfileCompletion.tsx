import { Link, useNavigate } from "react-router-dom";
import { WORKER_PROFILE_COMPLETE_MESSAGE, workerProfileCompletion, type WorkerProfileFields } from "@/lib/worker-profile";
import { CheckCircle2, Circle, PartyPopper } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { CLIENT_PROFILE_COMPLETE_MESSAGE, clientProfileCompletion, type ClientProfileFields } from "@/lib/client-profile";
import { cn } from "@/lib/utils";

/** Small circular percentage shown beside an avatar. */
export function CompletionRing({ percent, className }: { percent: number; className?: string }) {
  const value = Math.max(0, Math.min(100, Math.round(percent)));
  const r = 15, c = 2 * Math.PI * r;
  return <span role="img" aria-label={`Profile ${value}% complete`} title={`Profile ${value}% complete`} className={cn("relative inline-flex h-9 w-9 shrink-0 items-center justify-center", className)}>
    <svg viewBox="0 0 36 36" className="h-full w-full -rotate-90" aria-hidden="true">
      <circle cx="18" cy="18" r={r} fill="none" strokeWidth="3" className="stroke-muted" />
      <circle cx="18" cy="18" r={r} fill="none" strokeWidth="3" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - value / 100)} className="stroke-primary transition-[stroke-dashoffset] duration-500 motion-reduce:transition-none" />
    </svg>
    <span className="absolute text-[9px] font-semibold tabular-nums" aria-hidden="true">{value}%</span>
  </span>;
}

/** Progress bar with the finished and pending profile fields. `editTo` adds a link to the form. */
export function ClientCompletionTracker({ profile, editTo, onNavigate, className }: { profile: ClientProfileFields | null | undefined; editTo?: string; onNavigate?: () => void; className?: string }) {
  const { percent, fields } = clientProfileCompletion(profile);
  return <section aria-label="Profile completion" className={cn("rounded-lg border border-border bg-card p-4", className)}>
    <div className="flex items-center justify-between gap-3"><h3 className="text-sm font-semibold">Profile completion</h3><span className="text-sm font-semibold tabular-nums text-primary">{percent}%</span></div>
    <Progress value={percent} className="mt-3 h-2" aria-label={`Profile ${percent}% complete`} />
    {percent === 100
      ? <p role="status" className="mt-3 flex items-start gap-2 text-sm font-medium text-primary"><PartyPopper className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />{CLIENT_PROFILE_COMPLETE_MESSAGE}</p>
      : <p className="mt-3 text-xs text-muted-foreground">You can post tasks at any time. A fuller profile helps professionals understand who they are working with.</p>}
    <ul className="mt-3 space-y-2">{fields.map(field => <li key={field.key} className="flex items-start gap-2 text-sm">
      {field.done ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" /> : <Circle className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />}
      <span className="min-w-0 flex-1"><span className={field.done ? "font-medium" : "font-medium text-muted-foreground"}>{field.label}</span><span className="sr-only">{field.done ? " – completed" : " – pending"}</span>{!field.done && <span className="block text-xs text-muted-foreground">{field.hint}</span>}</span>
      <span className="shrink-0 text-xs tabular-nums text-muted-foreground">{field.weight}%</span>
    </li>)}</ul>
    {editTo && percent < 100 && <Button asChild size="sm" variant="outline" className="mt-4" onClick={onNavigate}><Link to={editTo}>Complete your profile</Link></Button>}
  </section>;
}

/** Worker profile progress: the four professional fields at 25% each, read from the saved profile. Each pending item jumps to its field in Settings. */
export function WorkerCompletionTracker({ profile, className }: { profile: WorkerProfileFields | null | undefined; className?: string }) {
  const { percent, fields, next } = workerProfileCompletion(profile);
  const navigate = useNavigate();
  const go = (fieldId: string) => navigate(`/settings?section=personal&focus=${fieldId}&t=${Date.now()}`);
  return <section aria-label="Professional profile completion" className={cn("rounded-lg border border-border bg-card p-4", className)}>
    <div className="flex items-center justify-between gap-3"><h3 className="text-sm font-semibold">Profile completion</h3><span className="text-sm font-semibold tabular-nums text-primary">{percent}%</span></div>
    <Progress value={percent} className="mt-3 h-2" aria-label={`Professional profile ${percent}% complete`} />
    {percent === 100
      ? <p role="status" className="mt-3 flex items-start gap-2 text-sm font-medium text-primary"><PartyPopper className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />{WORKER_PROFILE_COMPLETE_MESSAGE}</p>
      : <p className="mt-3 text-xs text-muted-foreground">Clients read your profile before choosing a professional. You can take tasks at any percentage.</p>}
    <ul className="mt-3 space-y-2">{fields.map(field => <li key={field.key} className="flex items-start gap-2 text-sm">
      {field.done ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" /> : <Circle className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />}
      <span className="min-w-0 flex-1">{field.done ? <span className="font-medium">{field.label}<span className="sr-only"> – completed</span></span>
        : <button type="button" onClick={() => go(field.fieldId)} className="text-left font-medium text-primary underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">{field.label}<span className="sr-only"> – pending, open this field</span></button>}
        {!field.done && <span className="block text-xs text-muted-foreground">{field.hint}</span>}</span>
      <span className="shrink-0 text-xs tabular-nums text-muted-foreground">{field.weight}%</span>
    </li>)}</ul>
    {next && <Button size="sm" variant="outline" className="mt-4" onClick={() => go(next.fieldId)}>Add your {next.label.toLowerCase()}</Button>}
  </section>;
}
