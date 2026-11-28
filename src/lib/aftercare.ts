type AftercareTask = { status: string; dispute_deadline: string | null; delivered_final_at: string | null };

/** Client may dispute an approved task only inside the server-set window and before marking it final. */
export function canDispute(task: AftercareTask, now: number) {
  return task.status === 'approved' && !task.delivered_final_at && !!task.dispute_deadline && now < new Date(task.dispute_deadline).getTime();
}

/** Chat becomes post-delivery collaboration once marked final, after the window closes, or after a resolution. */
export function isPostDelivery(task: AftercareTask, now: number) {
  return task.status === 'resolved' || (task.status === 'approved' && !canDispute(task, now));
}
