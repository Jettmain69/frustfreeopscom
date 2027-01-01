export type Negotiation = {
  id: string; task_id: string; worker_id: string; client_id: string;
  status: 'active' | 'accepted' | 'declined' | 'closed'; started_at: string;
  title: string; description: string; deadline: string | null; price: number;
  task_status: string; locked_by: string | null; worker_name: string;
  /** Storage path of the worker's picture, if any. */
  worker_avatar_url?: string | null;
};

// Interest requests never expire: every client (Free and Pro) reviews the worker and accepts or declines.
export const canMessageNegotiation = (n: Negotiation, userId: string) =>
  (userId === n.worker_id || userId === n.client_id) &&
  ((n.status === 'active' && n.task_status === 'open') ||
  (n.status === 'accepted' && n.locked_by === n.worker_id && ['locked', 'submitted', 'approved', 'disputed'].includes(n.task_status)));
export const canDecideNegotiation = (n: Negotiation, userId: string) => n.status === 'active' && n.client_id === userId && n.task_status === 'open';
/** Other workers' interest never blocks a task: only the worker's own open request or an earlier decline does. Mirrors start_task_negotiation(). */
export const canExpressInterest = (hasOwnOpenRequest: boolean, previouslyDeclined: boolean) => !hasOwnOpenRequest && !previouslyDeclined;
export const negotiationStatusLabel = (status: Negotiation['status'], isClient: boolean) => status === 'active' ? (isClient ? 'Interested · Review profile, then accept or decline' : 'Awaiting client decision') : status === 'accepted' ? 'Professional assigned' : status === 'closed' ? 'Another professional was chosen' : 'Professional declined';

/** Request history must reflect the current assignment, not just its original acceptance. */
export function negotiationTaskState(n: Negotiation): 'waiting' | 'ongoing' | 'completed' | 'declined' | 'closed' {
  if (n.status === 'closed') return 'closed';
  if (n.status === 'declined') return 'declined';
  if (n.status === 'active') return n.task_status === 'open' ? 'waiting' : 'closed';
  if (n.locked_by !== n.worker_id) return 'closed';
  if (['approved', 'resolved'].includes(n.task_status)) return 'completed';
  if (['locked', 'submitted', 'disputed'].includes(n.task_status)) return 'ongoing';
  return 'closed';
}

/** Worker history has no conversation action on completed or closed projects. */
export function showNegotiationActions(n: Negotiation, isClient: boolean): boolean {
  const state = negotiationTaskState(n);
  return isClient || (state !== 'closed' && state !== 'completed');
}
