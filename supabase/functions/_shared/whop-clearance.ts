// Read-only provider checks. Approval/ledger credit alone never proves funds can be sent.
export type WhopAccount = { id?: string; external_id?: string; parent_account?: { id?: string }; parent_account_id?: string; status?: string; payouts_enabled?: boolean; verification?: { individual?: { status?: string } }; capabilities?: { transfer?: string }; balances?: { symbol?: string; breakdown?: { available?: string } }[] };
export function accountOwnershipError(account: WhopAccount, accountId: string, companyId: string, workerId: string): string | null {
  return account.id === accountId && (account.parent_account?.id ?? account.parent_account_id) === companyId && account.external_id === workerId ? null : 'Whop payout account ownership could not be verified.';
}
export function workerAccountError(account: WhopAccount): string | null {
  return account.status === 'active' && account.payouts_enabled === true && account.verification?.individual?.status === 'approved' ? null : 'Whop has not cleared this worker account for payouts.';
}
export function platformBalanceError(account: WhopAccount, companyId: string, amount: number): string | null {
  const available = account.balances?.find(b => b.symbol?.toUpperCase() === 'USD')?.breakdown?.available;
  if (account.id !== companyId || account.status !== 'active' || account.payouts_enabled !== true || account.capabilities?.transfer !== 'active') return 'Whop has restricted platform transfers.';
  if (available === undefined || !Number.isFinite(Number(available)) || Number(available) < amount) return 'Whop has not released enough settled USD funds for this withdrawal.';
  return null;
}
export function paymentClearanceError(payment: Record<string, unknown>, companyId: string, now = Date.now()): string | null {
  const settled = typeof payment.settlement_time_at === 'string' ? Date.parse(payment.settlement_time_at) : NaN;
  if (payment.account_id !== companyId || payment.currency !== 'usd' || payment.status !== 'paid') return 'The original live funding payment could not be verified.';
  if (!Number.isFinite(settled) || settled > now || !Array.isArray(payment.holds) || payment.holds.length > 0) return 'The original payment is unsettled or restricted by Whop.';
  return null;
}
export function membershipOwnershipError(m: Record<string, unknown>, companyId: string, planId: string, userId: string): string | null {
  const account = m.account as { id?: string } | undefined, variant = m.variant as { id?: string } | undefined, plan = m.plan as { id?: string } | undefined, metadata = m.metadata as Record<string, unknown> | undefined;
  return (m.account_id ?? account?.id) === companyId && (m.variant_id ?? variant?.id ?? plan?.id) === planId && metadata?.kind === 'pro' && metadata?.user_id === userId ? null : 'Subscription ownership or plan mismatch';
}
// A saved live reference is a recovery candidate, never proof of ownership.
// A missing/failed GET must not be interpreted as permission to create a replacement.
export async function recoverWorkerAccount(
  profile: { whop_account_environment: string | null; whop_account_id: string | null; whop_sandbox_account_id: string | null },
  company: string, worker: string, lookup: (id: string) => Promise<WhopAccount>,
) {
  const id = profile.whop_account_id;
  if (!id) return null;
  if (profile.whop_account_environment === 'sandbox' && profile.whop_sandbox_account_id === id) return null;
  if (profile.whop_account_environment !== 'live' || profile.whop_sandbox_account_id === id ||
      !/^biz_[A-Za-z0-9]+$/.test(id) || !company || id === company) {
    throw new Error('Payout account reference requires verification');
  }
  const account = await lookup(id);
  if (!account || accountOwnershipError(account, id, company, worker)) {
    throw new Error('Payout account ownership mismatch');
  }
  return account;
}
