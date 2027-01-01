import type { Tables } from '@/integrations/supabase/types';

export type AdminTask = Tables<'tasks'> & { client_name: string | null; client_email: string | null; worker_name: string | null; worker_email: string | null };
export type ResolutionAction = 'release' | 'refund' | 'split';
export const TASK_STATUSES = ['pending_price_review', 'payment_due', 'needs_client_revision', 'declined', 'taken_down', 'scheduling_open', 'open', 'agreement_pending', 'locked', 'submitted', 'approved', 'disputed', 'resolved', 'cancelled'] as const;
export const actionLabels: Record<ResolutionAction, string> = { release: 'Release payment to professional', refund: 'Refund client', split: 'Split payment' };
export { money } from './currency';
export const timestamp = (value: string) => new Date(value).toLocaleString();

export function allocationFor(price: number, action: ResolutionAction, worker: string, client: string) {
  if (action === 'release') return { worker: price, client: 0 };
  if (action === 'refund') return { worker: 0, client: price };
  const cents = (value: string) => /^\d+(\.\d{1,2})?$/.test(value.trim()) ? Math.round(Number(value) * 100) : NaN;
  const w = cents(worker); const c = cents(client);
  if (!Number.isSafeInteger(w) || !Number.isSafeInteger(c) || w + c !== Math.round(price * 100)) return null;
  return { worker: w / 100, client: c / 100 };
}

/** Mirrors worker_raise_dispute(): a worker may dispute their assignment while it is in progress or awaiting review. */
export const WORKER_DISPUTE_MIN_REASON = 10;
export const workerCanDispute = (status: string) => status === 'locked' || status === 'submitted';
export function workerDisputeReasonError(reason: string) {
  const length = reason.trim().length;
  if (length < WORKER_DISPUTE_MIN_REASON) return `Explain what went wrong (at least ${WORKER_DISPUTE_MIN_REASON} characters).`;
  if (length > 2000) return 'Keep the reason under 2000 characters.';
  return null;
}
/** Who opened the dispute, for the team's view. Older disputes carry no record and were all raised by clients. */
export const disputeRaisedByLabel = (task: { dispute_raised_by?: string | null; locked_by: string | null }) =>
  task.dispute_raised_by && task.dispute_raised_by === task.locked_by ? 'Professional’s dispute reason' : 'Client’s dispute reason';
