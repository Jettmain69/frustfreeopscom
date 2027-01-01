import { Fragment } from "react";
import { Check, Flag } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { taskTrack } from "@/lib/milestones";
import type { PhaseDot } from "@/hooks/use-blueprint";
import { hourlyProjectProgress } from "@/lib/hourly";

/** Progress line on an ongoing task card, for the client or (viewer="worker") the assigned worker: one dot per phase (or per stage when the task has no plan), filled as the worker completes it, with a flag where the client's review is needed. The worker sees the same dots, told that the client is reviewing, with a button to update progress. */
export function TaskProgressTrack({ taskStatus, phases, onOpen, viewer = "client", pricingType }: { taskStatus: string; phases?: PhaseDot[]; onOpen?: () => void; viewer?: "client" | "worker"; pricingType?: string | null }) {
  const worker = viewer === "worker";
  const hourly = pricingType === "hourly";
  const disputed = taskStatus === "disputed";
  const project = hourlyProjectProgress(taskStatus);
  const { steps, reviewNeeded } = hourly
    ? { steps: [{ label: disputed ? "Disputed" : "Milestone 1: Complete the project", filled: project.done === 1, review: project.reviewNeeded, revision: false, ...(disputed ? { disputed: true } : {}) }], reviewNeeded: project.reviewNeeded }
    : taskTrack(taskStatus, phases);
  const done = steps.filter(s => s.filled).length;
  return (
    <div className="border-t border-border pt-4 sm:col-span-2" aria-label="Task progress">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs font-medium text-muted-foreground"><span className="tabular-nums">{done} of {steps.length}</span> {hourly ? "milestone" : phases?.length ? "phases" : "steps"} complete</p>
        {disputed ? (
          <span role="status" className="inline-flex items-center gap-1.5 rounded-full bg-destructive/15 px-2.5 py-1 text-xs font-semibold text-destructive">
            <span className="inline-flex h-4 w-4 items-center justify-center rounded-full bg-destructive text-[11px] font-bold leading-none text-destructive-foreground" aria-hidden="true">!</span>
            Disputed
          </span>
        ) : reviewNeeded && (
          <span role="status" className={cn("inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold", worker ? "bg-primary/10 text-primary" : "bg-destructive/10 text-destructive")}>
            <Flag className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
            {worker ? "Waiting for client review" : "Review required"}
          </span>
        )}
      </div>
      <ol className="mt-3 flex items-start">
        {steps.map((s, i) => (
          <Fragment key={s.label}>
            {i > 0 && <li aria-hidden="true" className={cn("mt-[9px] h-0.5 min-w-3 flex-1 rounded-full", s.disputed ? "bg-destructive" : s.filled ? "bg-primary" : "bg-border")} />}
            <li className="flex w-5 flex-none flex-col items-center" title={s.label}>
              <span className={cn("relative flex h-5 w-5 items-center justify-center rounded-full border-2", s.disputed ? "border-destructive bg-destructive text-destructive-foreground" : s.filled ? "border-primary bg-primary text-primary-foreground" : s.revision ? "border-destructive bg-background" : "border-border bg-background")}>
                {s.disputed ? <span className="text-xs font-bold leading-none" aria-hidden="true">!</span> : s.filled && <Check className="h-3 w-3" aria-hidden="true" />}
                {s.review && <Flag className={cn("absolute -right-2.5 -top-3 h-3.5 w-3.5", worker ? "fill-primary text-primary" : "fill-destructive text-destructive")} aria-hidden="true" />}
              </span>
              <span className="sr-only">{s.label}: {s.disputed ? "disputed" : s.review ? (worker ? "completed, waiting for the client's review" : "completed by the professional, your review is required") : s.filled ? "complete" : s.revision ? "revision requested" : "not done yet"}</span>
            </li>
          </Fragment>
        ))}
      </ol>
      {worker ? onOpen && <Button className="mt-3" size="sm" variant="outline" onClick={onOpen}>{phases?.length && taskStatus === "locked" ? "Update progress" : "View progress"}</Button>
        : reviewNeeded && onOpen && <Button className="mt-3" size="sm" variant="outline" onClick={onOpen}>{taskStatus === "submitted" ? "Review the work" : "Review phase"}</Button>}
    </div>
  );
}
