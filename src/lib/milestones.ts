import type { Tables } from "@/integrations/supabase/types";
import { MILESTONE_CONFIG, milestoneEligible } from "../../supabase/functions/_shared/milestone-engine";

// Milestone module rules shared by the screens. Eligibility and calculations live in the shared engine
// (supabase/functions/_shared/milestone-engine.ts); the database functions enforce the same limits.
export { MILESTONE_CONFIG, milestoneEligible };
export type Blueprint = Tables<"project_blueprints">;
export type Milestone = Tables<"blueprint_milestones">;
export type MilestoneSubmission = Tables<"milestone_submissions">;
export type MilestoneReview = Tables<"milestone_reviews">;
export type Criterion = { id: string; text: string; source_quote: string };
/** What a plan shows before it belongs to a worker: the saved plan on an unpaid post and the public view of an open task. */
export type PlanMilestone = Pick<Milestone, "sequence" | "title" | "description" | "expected_output" | "estimated_hours" | "allocation_cents" | "target_date" | "acceptance_criteria" | "evidence_requirements" | "depends_on"> & { status?: string };
export type PlanOutline = { version: number; total_hours: number; budget_cents: number; analysis: unknown; milestones: PlanMilestone[] };
export type PostPlanStatus = "none" | "generated" | "needs_clarification" | "infeasible" | "failed";

/**
 * Owner's rule: a task that qualifies for milestones can be paid for only once its plan exists; an unclear brief or an
 * impossible deadline must be fixed first. whop-checkout enforces the same on the server.
 */
export const canPayForPost = (post: { price: number; hasPlan: boolean }) => !milestoneEligible(post.price) || post.hasPlan;
export const POST_PLAN_PROBLEM: Record<string, string> = {
  needs_clarification: "The task details are not clear enough for a reliable milestone plan.",
  infeasible: "This work cannot be scheduled before the deadline you chose.",
  failed: "The milestone plan could not be prepared right now.",
};

/** Whole-dollar phase reference value for display only; saved allocations and settlement stay exact. */
export const milestoneDisplayDollars = (allocationCents: number) => Math.round(allocationCents / 100);

/** Mirrors milestone_revision_limit(): revision rounds included per milestone. */
export const MILESTONE_REVISION_LIMIT = 2;
export const MILESTONE_PAYMENT_NOTE = "The work is split into phases. The professional ticks each phase complete and keeps working; the final phase carries the delivered work and sends the whole project for the client's review. Phases do not release payments — the full task payment is settled only after final approval.";

export const MILESTONE_STATUS_LABEL: Record<string, string> = { pending: "Not started", submitted: "Completed", revision_requested: "Revision requested", verified: "Verified" };

const IN_PROGRESS = ["locked", "submitted"];
/**
 * Owner's rule: phases are uploaded in order. The worker can upload a phase that is pending or sent back once both sides
 * confirmed the plan and every earlier phase has its upload. Mirrors submit_milestone().
 */
export const canSubmitMilestone = (m: Pick<Milestone, "status" | "sequence">, blueprintStatus: string, taskStatus: string, all: Pick<Milestone, "status" | "sequence">[] = []) =>
  blueprintStatus === "agreed" && IN_PROGRESS.includes(taskStatus) && (m.status === "pending" || m.status === "revision_requested") && !all.some(e => e.sequence < m.sequence && e.status === "pending");
/** Uploading the last phase sends the whole project to the client's review. */
export const isFinalPhase = (m: Pick<Milestone, "sequence">, all: Pick<Milestone, "sequence">[]) => all.every(e => e.sequence <= m.sequence);
/** Every phase needs the work attached, as a link or a file, before it counts as complete (owner's rule). Mirrors submit_milestone(). */
export const phaseUploadReady = (url: string, hasFile: boolean) => url.trim() !== "" || hasFile;
/** Share of phases the worker has completed (ticked or verified); a phase sent back for changes is not complete. */
export const phaseProgress = (all: Pick<Milestone, "status">[]) => { const done = all.filter(m => m.status === "submitted" || m.status === "verified").length; return { done, total: all.length, percent: all.length ? Math.round((done / all.length) * 100) : 0 }; };
/** Progress of a task that has no phase plan, by its stage. */
export const stageProgress = (taskStatus: string) => taskStatus === "approved" || taskStatus === "resolved" ? 100 : taskStatus === "submitted" || taskStatus === "disputed" ? 66 : taskStatus === "locked" ? 33 : 0;
/** The client reviews only a waiting submission. */
export const canReviewMilestone = (m: Pick<Milestone, "status">, taskStatus: string) => IN_PROGRESS.includes(taskStatus) && m.status === "submitted";
/** Running out of revision rounds never forces acceptance: the client can still verify or raise a dispute. */
export const canRequestMilestoneRevision = (m: Pick<Milestone, "status" | "revision_rounds_used">, taskStatus: string) => canReviewMilestone(m, taskStatus) && m.revision_rounds_used < MILESTONE_REVISION_LIMIT;

export const asList = <T,>(value: unknown): T[] => (Array.isArray(value) ? (value as T[]) : []);

export type TrackStep = { label: string; filled: boolean; review: boolean; revision: boolean; disputed?: boolean };
/**
 * The dotted progress line under a client's ongoing task. With a plan there is one dot per phase: it fills as soon as the
 * worker marks the phase complete and carries a review flag until the client checks it. Without a plan the dots are the
 * task's stages. `reviewNeeded` is true whenever something waits on the client.
 */
export const taskTrack = (taskStatus: string, phases: Pick<Milestone, "sequence" | "title" | "status">[] = []): { steps: TrackStep[]; reviewNeeded: boolean; disputed: boolean } => {
  const finalReview = taskStatus === "submitted";
  const disputed = taskStatus === "disputed";
  if (phases.length) {
    const steps: TrackStep[] = [...phases].sort((a, b) => a.sequence - b.sequence).map(m => ({ label: `Phase ${m.sequence}: ${m.title}`, filled: m.status === "submitted" || m.status === "verified", review: canReviewMilestone(m, taskStatus), revision: m.status === "revision_requested" }));
    if (disputed) {
      const idx = steps.findIndex(s => !s.filled);
      const target = idx === -1 ? steps.length - 1 : idx;
      if (steps[target]) steps[target] = { ...steps[target], disputed: true };
    }
    return { steps, reviewNeeded: finalReview || steps.some(s => s.review), disputed };
  }
  const reached = finalReview || disputed ? 3 : taskStatus === "locked" ? 2 : 1;
  const steps: TrackStep[] = ["Posted", "Professional assigned", "Work submitted", "Approved"].map((label, i) => ({
    label: disputed && i === 3 ? "Disputed" : label,
    filled: i < reached,
    review: i === 2 && finalReview,
    revision: false,
    ...(disputed && i === 3 ? { disputed: true } : {}),
  }));
  return { steps, reviewNeeded: finalReview, disputed };
};
