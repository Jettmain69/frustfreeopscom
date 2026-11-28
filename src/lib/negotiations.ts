export type Negotiation = {
  id: string; task_id: string; worker_id: string; client_id: string;
  status: 'active' | 'accepted' | 'declined'; started_at: string; expires_at: string;
  title: string; description: string; deadline: string | null; price: number;
  task_status: string; locked_by: string | null; worker_name: string;
};

export const NEGOTIATION_WINDOW_MS = 5 * 60 * 1000;
export const negotiationRemaining = (expiresAt: string, now = Date.now()) => Math.max(0, new Date(expiresAt).getTime() - now);
export const canMessageNegotiation = (n: Negotiation, userId: string, now = Date.now()) =>
  (userId === n.worker_id || userId === n.client_id) &&
  ((n.status === 'active' && n.task_status === 'open' && negotiationRemaining(n.expires_at, now) > 0) ||
  (n.status === 'accepted' && n.locked_by === n.worker_id && ['locked', 'submitted', 'approved', 'disputed'].includes(n.task_status)));
export const canDecideNegotiation = (n: Negotiation, userId: string) => n.status === 'active' && n.client_id === userId && n.task_status === 'open';
export const canExpressInterest = (activeId: string | null, previouslyDeclined: boolean) => activeId === null && !previouslyDeclined;