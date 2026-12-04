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

/** Mirrors milestone_revision_limit(): revision rounds included per milestone. */
export const MILESTONE_REVISION_LIMIT = 2;
export const MILESTONE_PAYMENT_NOTE = "Milestones are progress checkpoints. They do not release payments — the full task payment is settled only after final completion.";

export const MILESTONE_STATUS_LABEL: Record<string, string> = { pending: "Not started", submitted: "Waiting for review", revision_requested: "Revision requested", verified: "Verified" };

const IN_PROGRESS = ["locked", "submitted"];
/** The worker can submit a milestone that is pending or sent back, once both sides confirmed the plan. */
export const canSubmitMilestone = (m: Pick<Milestone, "status">, blueprintStatus: string, taskStatus: string) => blueprintStatus === "agreed" && IN_PROGRESS.includes(taskStatus) && (m.status === "pending" || m.status === "revision_requested");
/** The client reviews only a waiting submission. */
export const canReviewMilestone = (m: Pick<Milestone, "status">, taskStatus: string) => IN_PROGRESS.includes(taskStatus) && m.status === "submitted";
/** Running out of revision rounds never forces acceptance: the client can still verify or raise a dispute. */
export const canRequestMilestoneRevision = (m: Pick<Milestone, "status" | "revision_rounds_used">, taskStatus: string) => canReviewMilestone(m, taskStatus) && m.revision_rounds_used < MILESTONE_REVISION_LIMIT;

export const asList = <T,>(value: unknown): T[] => (Array.isArray(value) ? (value as T[]) : []);
