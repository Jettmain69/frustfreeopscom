// Which of a client's Whop memberships counts as their Client Pro subscription.
export const LIVE_MEMBERSHIP = ['active', 'trialing', 'past_due', 'canceling'];
export type ProMembership = { id?: string; status?: string; cancel_at_period_end?: boolean; current_period_end?: string | null; expires_at?: string | null; metadata?: Record<string, unknown> | null; account?: { id?: string }; variant_id?: string };
type Call = (path: string) => Promise<{ data?: unknown; page_info?: { has_next_page?: boolean; end_cursor?: unknown } }>;

/** The account's live subscription as Whop records it; it can exist before our own record does. Read-only. */
export async function findProMembership(call: Call, companyId: string, userId: string): Promise<string | null> {
  let cursor: string | undefined;
  do {
    const query = new URLSearchParams({ account_id: companyId, first: '100' }); if (cursor) query.set('after', cursor);
    const list = await call(`/memberships?${query}`);
    const found = ((list.data ?? []) as ProMembership[]).find(m => m.metadata?.kind === 'pro' && m.metadata?.user_id === userId && LIVE_MEMBERSHIP.includes(String(m.status)));
    if (found?.id) return found.id;
    const next = list.page_info?.has_next_page ? list.page_info.end_cursor : undefined;
    if (next && (typeof next !== 'string' || next === cursor)) throw new Error('Subscription lookup could not finish safely.');
    cursor = next as string | undefined;
  } while (cursor);
  return null;
}

/**
 * What a confirmed membership status means for the account. `linked` is the membership the account's Pro belongs to and
 * `linkedStatus` its current status in Whop. An old membership ending never removes access given by another one (or by
 * complimentary Pro), and a second live subscription is held for review because the client may be paying twice.
 */
export function proMembershipChange(incoming: { id: string; status: unknown }, linked: string | null, linkedStatus?: unknown): 'activate' | 'deactivate' | 'review' | 'ignore' {
  const status = String(incoming.status);
  if (['active', 'trialing', 'canceling'].includes(status)) return !linked || linked === incoming.id || !LIVE_MEMBERSHIP.includes(String(linkedStatus)) ? 'activate' : 'review';
  if (['canceled', 'expired', 'completed'].includes(status)) return linked === incoming.id ? 'deactivate' : 'ignore';
  return 'ignore';
}
