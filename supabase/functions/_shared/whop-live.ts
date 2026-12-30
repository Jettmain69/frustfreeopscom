// The database switch is service-only and starts disabled. No browser/admin settings setter can enable it.
export const LIVE_MONEY_LOCK_MESSAGE = 'Live payments are paused pending founder approval of a controlled production test.'
type Store = { rpc: (name: string, args?: Record<string, unknown>) => PromiseLike<{ data: unknown; error: unknown }> }
export async function liveMoneyError(store: Store): Promise<string | null> {
  const { data, error } = await store.rpc('live_money_enabled')
  return !error && data === true ? null : LIVE_MONEY_LOCK_MESSAGE
}
/** Starting a payment, refund or withdrawal also needs the account to be open: during a controlled launch only the approved test accounts, within their end time and amount limit. */
export async function moneyStartError(store: Store, userId: string, amount: number | null = null): Promise<string | null> {
  const locked = await liveMoneyError(store)
  if (locked) return locked
  const { data, error } = await store.rpc('money_start_allowed', { _user: userId, _amount: amount })
  return !error && data === true ? null : 'Live payments are not open for this account or amount yet.'
}
/** Cancellation stops renewal; it needs the money lock, not a new-purchase account/window permission. */
export async function subscriptionActionError(store: Store, action: 'status' | 'cancel'): Promise<string | null> {
  return action === 'status' ? null : liveMoneyError(store);
}
export async function liveRecordError(store: Store, table: string, id: string): Promise<string | null> {
  const { data, error } = await store.rpc('financial_record_is_live', { _table: table, _id: id })
  return !error && data === true ? null : 'This historical financial record is quarantined and cannot use live payments.'
}
