// The database switch is service-only and starts disabled. No browser/admin settings setter can enable it.
export const LIVE_MONEY_LOCK_MESSAGE = 'Live payments are paused pending founder approval of a controlled production test.'
type Store = { rpc: (name: string, args?: Record<string, unknown>) => PromiseLike<{ data: unknown; error: unknown }> }
export async function liveMoneyError(store: Store): Promise<string | null> {
  const { data, error } = await store.rpc('live_money_enabled')
  return !error && data === true ? null : LIVE_MONEY_LOCK_MESSAGE
}
export async function liveRecordError(store: Store, table: string, id: string): Promise<string | null> {
  const { data, error } = await store.rpc('financial_record_is_live', { _table: table, _id: id })
  return !error && data === true ? null : 'This historical financial record is quarantined and cannot use live payments.'
}
