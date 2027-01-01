import { LoaderCircle, Milestone as MilestoneIcon } from "lucide-react";
import { useTaskPublicPlan } from "@/hooks/use-blueprint";
import { MilestoneCard, PlanSummary } from "./MilestonePlan";

/** The milestone plan of an open task, shown to anyone browsing it. Read-only: it becomes active once a worker is assigned. */
export function TaskPublicPlan({ taskId }: { taskId: string }) {
  const { data, isLoading, isError } = useTaskPublicPlan(taskId);
  if (isLoading) return <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground"><LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />Loading milestones…</p>;
  if (isError) return <p role="alert" className="text-sm text-destructive">The milestones could not be loaded.</p>;
  if (!data) return null;
  const milestones = data.milestones ?? [];
  return <section aria-labelledby={`public-plan-${taskId}`} className="space-y-3 border-t border-border pt-4">
    <h3 id={`public-plan-${taskId}`} className="flex items-center gap-2 text-base font-semibold"><MilestoneIcon className="h-4 w-4" aria-hidden="true" />Milestones</h3>
    <PlanSummary blueprint={data} count={milestones.length} />
    <div className="grid gap-3">{milestones.map(m => <MilestoneCard key={m.sequence} milestone={m} />)}</div>
    <p className="text-sm text-muted-foreground">Milestones become active for sharing work and updates once the client accepts a professional for this task.</p>
  </section>;
}
