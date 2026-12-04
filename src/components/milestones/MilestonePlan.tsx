import { useEffect, useRef, type ReactNode } from "react";
import { LoaderCircle, Milestone as MilestoneIcon } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useBlueprint, useGenerateBlueprint } from "@/hooks/use-blueprint";
import { money } from "@/lib/currency";
import { MILESTONE_PAYMENT_NOTE, MILESTONE_STATUS_LABEL, asList, milestoneEligible, type Criterion, type PlanMilestone, type PlanOutline } from "@/lib/milestones";

const day = (iso: string | null) => (iso ? new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(new Date(iso)) : "No date");

/** One milestone exactly as generated. There is no edit control anywhere: plans change only through a new version. */
export function MilestoneCard({ milestone, showStatus, children }: { milestone: PlanMilestone; showStatus?: boolean; children?: ReactNode }) {
  const criteria = asList<Criterion>(milestone.acceptance_criteria);
  const evidence = asList<string>(milestone.evidence_requirements);
  const after = asList<number>(milestone.depends_on);
  return <article className="rounded-lg border border-border bg-background/40 p-4 text-sm">
    <div className="flex flex-wrap items-start justify-between gap-2">
      <h4 className="min-w-0 break-words font-semibold">{milestone.sequence}. {milestone.title}</h4>
      {showStatus && milestone.status && <Badge variant={milestone.status === "verified" ? "default" : "secondary"}>{MILESTONE_STATUS_LABEL[milestone.status] ?? milestone.status}</Badge>}
    </div>
    <p className="mt-1 text-xs text-muted-foreground tabular-nums">About {Number(milestone.estimated_hours)} h · Target {day(milestone.target_date)} · Value {money(milestone.allocation_cents / 100)}{after.length > 0 && ` · After milestone ${after.join(", ")}`}</p>
    <p className="mt-2 whitespace-pre-wrap break-words">{milestone.description}</p>
    <p className="mt-2 break-words"><span className="text-muted-foreground">Expected result: </span>{milestone.expected_output}</p>
    <p className="mt-3 text-xs font-medium uppercase text-muted-foreground">Acceptance criteria</p>
    <ul className="mt-1 list-disc space-y-1 pl-5">{criteria.map(c => <li key={c.id ?? c.text} className="break-words">{c.text}</li>)}</ul>
    {evidence.length > 0 && <><p className="mt-3 text-xs font-medium uppercase text-muted-foreground">Evidence to submit</p><ul className="mt-1 list-disc space-y-1 pl-5">{evidence.map(e => <li key={e} className="break-words">{e}</li>)}</ul></>}
    {children}
  </article>;
}

export function PlanSummary({ blueprint, count }: { blueprint: Pick<PlanOutline, "version" | "total_hours" | "budget_cents" | "analysis">; count: number }) {
  const caution = Boolean((blueprint.analysis as { caution?: boolean } | null)?.caution);
  return <div className="space-y-2 text-sm">
    <p className="text-muted-foreground tabular-nums">Version {blueprint.version} · {count} {count === 1 ? "milestone" : "milestones"} · about {Number(blueprint.total_hours)} hours · {money(blueprint.budget_cents / 100)} in total</p>
    <p className="rounded-md border border-border bg-muted/40 p-3">{MILESTONE_PAYMENT_NOTE} The plan was prepared automatically from the task details and cannot be edited by either side.</p>
    {caution && <p role="note" className="rounded-md border border-amber-500/40 bg-amber-500/10 p-3">Some task details were unclear, so read this plan carefully before you agree.</p>}
  </div>;
}

/**
 * The milestone plan inside the Project Agreement. It prepares the plan the first time either side opens the
 * agreement; if no reliable plan can be made the agreement simply continues without milestones.
 */
export function MilestonePlan({ taskId, price, onBusyChange }: { taskId: string; price: number; onBusyChange?: (busy: boolean) => void }) {
  const eligible = milestoneEligible(price);
  const generate = useGenerateBlueprint(taskId);
  const waiting = generate.data?.status === "in_progress";
  const query = useBlueprint(taskId, waiting);
  const asked = useRef(false);
  const blueprint = query.data?.blueprint ?? null;
  const loaded = query.isSuccess;
  useEffect(() => {
    if (!eligible || !loaded || blueprint || asked.current) return;
    asked.current = true;
    generate.mutate();
  }, [eligible, loaded, blueprint, generate]);
  const busy = eligible && !blueprint && (query.isLoading || generate.isPending || waiting);
  useEffect(() => { onBusyChange?.(busy); return () => onBusyChange?.(false); }, [busy, onBusyChange]);
  if (!eligible) return null;
  const result = generate.data;
  return <section aria-labelledby={`plan-${taskId}`} className="space-y-3 border-t border-border pt-4">
    <h3 id={`plan-${taskId}`} className="flex items-center gap-2 text-base font-semibold"><MilestoneIcon className="h-4 w-4" />Milestone plan</h3>
    {busy && <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground"><LoaderCircle className="h-4 w-4 animate-spin" />Preparing the milestone plan from the task details. This can take up to a minute…</p>}
    {blueprint && <>
      <PlanSummary blueprint={blueprint} count={query.data!.milestones.length} />
      <div className="grid gap-3">{query.data!.milestones.map(m => <MilestoneCard key={m.id} milestone={m} />)}</div>
      <p className="text-sm text-muted-foreground">Agreeing to this Project Agreement also confirms this exact milestone plan.</p>
    </>}
    {!blueprint && !busy && result && result.status !== "generated" && result.status !== "not_eligible" && <div role="status" className="space-y-2 rounded-md border border-border bg-muted/40 p-3 text-sm">
      <p className="font-medium">{result.status === "needs_clarification" ? "The task details are not clear enough for a reliable milestone plan." : result.status === "infeasible" ? "A milestone plan could not be scheduled before the deadline." : "The milestone plan is not available right now."}</p>
      {(result.reasons ?? []).length > 0 && <ul className="list-disc space-y-1 pl-5">{result.reasons!.map(r => <li key={r} className="break-words">{r}</li>)}</ul>}
      <p className="text-muted-foreground">You can still agree and work on this task without milestones.{result.status !== "failed" && " If the client updates the task details, a plan can be prepared again."}</p>
      <Button size="sm" variant="outline" onClick={() => generate.mutate()}>Try again</Button>
    </div>}
  </section>;
}
