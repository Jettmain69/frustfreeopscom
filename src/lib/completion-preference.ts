/** Free clients (and tasks without an assigned worker) go straight to rating. */
export function afterApprovalStep(plan: string | null | undefined, workerId: string | null): 'preferred' | 'done' {
  return plan === 'pro' && !!workerId ? 'preferred' : 'done';
}

/** No is deliberately a no-op, even if the worker was previously saved. */
export async function savePreferredChoice(add: boolean, workerId: string | null, save: (id: string) => Promise<void>): Promise<boolean> {
  if (!add) return false;
  if (!workerId) throw new Error('No assigned professional');
  await save(workerId);
  return true;
}