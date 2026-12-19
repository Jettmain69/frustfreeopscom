export type TaskUnread = { task_id: string; negotiation_id: string | null; unread: number };

/** The full task chat includes its accessible negotiation history; a request chat is scoped to one worker. */
export function taskUnreadCount(rows: TaskUnread[], taskId: string, negotiationId?: string): number {
  return rows.filter(r => r.task_id === taskId && (!negotiationId || r.negotiation_id === negotiationId)).reduce((total, r) => total + Number(r.unread), 0);
}

export function taskNotificationHref(n: { task_id: string; kind: string; negotiation_id?: string | null }): string {
  const params = new URLSearchParams({ task: n.task_id, panel: n.kind === 'new_message' || n.kind.startsWith('revision_') ? 'messages' : 'details' });
  if (n.kind === 'new_message' && n.negotiation_id) params.set('negotiation', n.negotiation_id);
  return `/dashboard?${params}`;
}