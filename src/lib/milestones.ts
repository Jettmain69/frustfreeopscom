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
