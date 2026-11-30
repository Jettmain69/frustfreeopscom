export type Negotiation = {
  id: string; task_id: string; worker_id: string; client_id: string;
  status: 'active' | 'accepted' | 'declined'; started_at: string;
  title: string; description: string; deadline: string | null; price: number;
  task_status: string; locked_by: string | null; worker_name: string;
};

// Interest requests never expire: Free clients' tasks lock instantly, Pro clients decide with no time limit.
export const canMessageNegotiation = (n: Negotiation, userId: string) =>
  (userId === n.worker_id || userId === n.client_id) &&
  ((n.status === 'active' && n.task_status === 'open') ||
  (n.status === 'accepted' && n.locked_by === n.worker_id && ['locked', 'submitted', 'approved', 'disputed'].includes(n.task_status)));
export const canDecideNegotiation = (n: Negotiation, userId: string) => n.status === 'active' && n.client_id === userId && n.task_status === 'open';
export const canExpressInterest = (activeId: string | null, previouslyDeclined: boolean) => activeId === null && !previouslyDeclined;
