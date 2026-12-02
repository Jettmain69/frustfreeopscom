export type Negotiation = {
  id: string; task_id: string; worker_id: string; client_id: string;
  status: 'active' | 'accepted' | 'declined'; started_at: string;
  title: string; description: string; deadline: string | null; price: number;
  task_status: string; locked_by: string | null; worker_name: string;
  /** Storage path of the worker's picture, if any. */
  worker_avatar_url?: string | null;
  /** Whether the task is already paid; unpaid tasks are paid as the client accepts. */
  paid?: boolean; amount_owed?: number;
  /** The client accepted this worker and the assignment waits only on payment. */
  accept_on_payment?: boolean;
};

// Interest requests never expire: every client (Free and Pro) reviews the worker and accepts or declines.
export const canMessageNegotiation = (n: Negotiation, userId: string) =>
  (userId === n.worker_id || userId === n.client_id) &&
  ((n.status === 'active' && n.task_status === 'open') ||
  (n.status === 'accepted' && n.locked_by === n.worker_id && ['locked', 'submitted', 'approved', 'disputed'].includes(n.task_status)));
export const canDecideNegotiation = (n: Negotiation, userId: string) => n.status === 'active' && n.client_id === userId && n.task_status === 'open';
export const canExpressInterest = (activeId: string | null, previouslyDeclined: boolean) => activeId === null && !previouslyDeclined;
/** Accepting on an unpaid task sends the client to pay first; the worker is assigned when payment is confirmed. */
export const acceptNeedsPayment = (n: Pick<Negotiation, 'paid'>) => n.paid === false;
