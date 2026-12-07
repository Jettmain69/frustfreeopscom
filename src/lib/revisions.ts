/** Revision Round rules shared by the client and worker screens; the database functions enforce the same steps. */

export type RevisionStatus = "requested" | "responded" | "approved" | "declined";
type Round = { status: string };

const isOpen = (round: Round) => round.status === "requested" || round.status === "responded";

/** The tab appears once work has been submitted and approved, and stays for any task that already has a round. */
export const revisionTabVisible = (taskStatus: string, roundCount: number) => taskStatus === "approved" || roundCount > 0;

/** Only the client asks for a revision, on approved work, one round at a time. */
export const canRequestRevision = (taskStatus: string, rounds: Round[], isClient: boolean) =>
  isClient && taskStatus === "approved" && !rounds.some(isOpen);

/** The assigned worker may also offer a revision on approved work; the client then approves or declines it (offer_revision_round). */
export const canOfferRevision = (taskStatus: string, rounds: Round[], isClient: boolean) =>
  !isClient && taskStatus === "approved" && !rounds.some(isOpen);

/** The worker answers a new request; the client decides once the worker has answered. */
export const revisionNeedsMe = (rounds: Round[], isClient: boolean) =>
  rounds.some(round => round.status === (isClient ? "responded" : "requested"));

/** Status wording each side sees in the Revision Round tab. */
export const revisionStatusLabel = (status: string, isClient: boolean): string => {
  if (status === "requested") return isClient ? "Revision requested — waiting for the worker" : "Revision requested — your response is needed";
  if (status === "responded") return isClient ? "Worker responded — approve or decline" : "Response sent — waiting for the client";
  if (status === "approved") return "Revision approved";
  if (status === "declined") return "Revision declined";
  return status;
};
