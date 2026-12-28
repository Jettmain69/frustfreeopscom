// One founder-approved live Pro purchase while whop_production_control.money_enabled stays false.
// WHOP_PRO_TEST = "<user id>|<ISO end time>", a server secret; an unset or unreadable value approves nobody.
export type ProTest = { userId: string; until: number };
type Lookup = (path: string) => Promise<Record<string, unknown>>;

export function readProTest(raw: string | undefined): ProTest | null {
  const [userId, end] = (raw ?? '').trim().split('|');
  const until = Date.parse(end ?? '');
  return /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(userId) && Number.isFinite(until) ? { userId, until } : null;
}

/** A new checkout needs the approved account and an open window. */
export const proTestOpen = (test: ProTest | null, userId: string, now = Date.now()) => test?.userId === userId && now < test.until;

/** Settling or cancelling what that account already bought stays possible after the window closes. */
export const isProTestAccount = (test: ProTest | null, userId: string) => test?.userId === userId;

/** Whop's own record, not the delivered message, decides whether an event is the approved buyer's Pro purchase. Throws when the lookup fails, so Whop retries. */
export async function isProTestEvent(test: ProTest | null, type: string, data: Record<string, unknown>, lookup: Lookup): Promise<boolean> {
  if (!test || typeof data.id !== 'string') return false;
  const path = type.startsWith('payment.') && /^pay_[A-Za-z0-9]+$/.test(data.id) ? `/payments/${data.id}`
    : type.startsWith('membership.') && /^mem_[A-Za-z0-9]+$/.test(data.id) ? `/memberships/${data.id}` : null;
  if (!path) return false;
  const record = await lookup(path);
  const nested = (key: string) => (record[key] as { metadata?: unknown } | null | undefined)?.metadata;
  const meta = (record.metadata ?? nested('checkout_configuration') ?? nested('membership')) as { kind?: unknown; user_id?: unknown } | null | undefined;
  return meta?.kind === 'pro' && meta.user_id === test.userId;
}
