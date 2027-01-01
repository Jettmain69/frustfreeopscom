// Withdrawal settlement rules shared by withdraw-funds, whop-webhook and reconcile-withdrawal.
// No Deno or network code lives here, so the app's tests run these exact rules against mocked Whop responses.
// The permitted status changes themselves are enforced by payout_apply_internal in the database.

export type Withdrawal = {
  id: string; status: string; amount: number | string; worker_id: string; requested_at: string
  whop_transfer_id: string | null; whop_payout_id: string | null; recovery_transfer_id: string | null; wallet_restored_at: string | null
}
export type Transfer = { id: string; status: 'processing' | 'succeeded' | 'failed'; amount: number | null; metadata: Record<string, unknown> }
export type Payout = { id: string; status: string; amount: number | null; fundsReturned: boolean; metadata: Record<string, unknown> }
export type FlowResult = { http: number; body: Record<string, unknown> }

export interface PayoutProvider {
  /** Sends platform → worker. Uses the withdrawal's own idempotency key, so a repeat can never move money twice. */
  createTransfer(w: Withdrawal, accountId: string): Promise<Transfer>
  /** Read-only lookup of that transfer by the withdrawal reference; never creates anything. */
  findTransfer(w: Withdrawal, accountId: string): Promise<Transfer | null>
  getTransfer(id: string): Promise<Transfer>
  createPayout(w: Withdrawal, accountId: string, methodId: string): Promise<Payout>
  findPayout(w: Withdrawal, accountId: string): Promise<Payout | null>
  getPayout(id: string, accountId: string): Promise<Payout>
  /** Pulls a failed or reversed payout back worker → platform, with its own idempotency key. */
  recover(w: Withdrawal, accountId: string): Promise<Transfer>
}
export interface PayoutStore {
  /** Moves the withdrawal to a status if that change is permitted; otherwise returns it unchanged. Throws when the database fails. */
  apply(id: string, to: string, refs?: Record<string, unknown>, reason?: string | null): Promise<Withdrawal>
  /** Marks the withdrawal for finance review without changing its status or any balance. */
  flag(id: string, reason: string, providerStatus?: string | null): Promise<Withdrawal>
}

/** Whop answered, but not with something we recognise: the outcome is unknown, never assumed. */
export class UnknownResponse extends Error { status = 0 }
export class StoreError extends Error {}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
export const cents = (value: unknown): number | null => {
  const raw = typeof value === 'object' && value !== null && 'amount' in value ? (value as { amount: unknown }).amount : value
  if ((typeof raw !== 'string' && typeof raw !== 'number') || raw === '') return null
  const n = Number(raw)
  return Number.isFinite(n) ? Math.round(n * 100) : null
}
export const payoutOutcome = (status: unknown): 'completed' | 'failed' | 'processing' =>
  status === 'completed' ? 'completed' : ['failed', 'canceled', 'denied', 'reversed'].includes(String(status)) ? 'failed' : 'processing'

// Whop refused the request outright, so nothing moved. Everything else (timeouts, dropped connections, 5xx,
// idempotency conflicts, unreadable answers) leaves the outcome unknown.
const REJECTED = new Set([400, 401, 402, 403, 404, 405, 410, 413, 415, 422, 429])
export function classifyProviderError(e: unknown): { outcome: 'rejected' | 'uncertain'; reason: string } {
  const status = typeof (e as { status?: unknown })?.status === 'number' ? (e as { status: number }).status : 0
  const reason = (e instanceof Error && e.message ? e.message : 'no answer from Whop').slice(0, 200)
  return { outcome: REJECTED.has(status) ? 'rejected' : 'uncertain', reason }
}

export function parseTransfer(raw: unknown): Transfer {
  const t = raw as Record<string, unknown> | null
  if (!t || typeof t.id !== 'string' || !['processing', 'succeeded', 'failed'].includes(String(t.status))) throw new UnknownResponse('Whop returned an unrecognised transfer')
  return { id: t.id, status: t.status as Transfer['status'], amount: cents(t.amount), metadata: (t.metadata ?? {}) as Record<string, unknown> }
}
export function parsePayout(raw: unknown): Payout {
  const p = raw as Record<string, unknown> | null
  if (!p || typeof p.id !== 'string' || typeof p.status !== 'string') throw new UnknownResponse('Whop returned an unrecognised payout')
  const failure = (p.failure ?? null) as Record<string, unknown> | null
  return { id: p.id, status: p.status, amount: cents(p.amount), fundsReturned: Boolean(failure?.funds_returned_at), metadata: (p.metadata ?? {}) as Record<string, unknown> }
}

/** The owner's minimum withdrawal; src/lib/wallet.ts and request_withdrawal() use the same amount. */
export const MIN_WITHDRAWAL = 5
/** Whop's bank minimums are mostly $10, so a smaller amount goes ahead only when Whop confirms the saved bank takes it. */
const NEEDS_CONFIRMED_LIMIT_BELOW = 10
/**
 * Checked before anything is reserved or sent: a payout Whop refuses later would leave the money in the worker's Whop balance.
 * `method` is the saved payout method as Whop lists it for this amount, with its quote.
 */
export function payoutAmountError(method: unknown, amount: number): string | null {
  const quote = (method as { quote?: Record<string, unknown> | null } | null | undefined)?.quote
  const limit = (v: unknown) => typeof v === 'number' && Number.isFinite(v) ? v : null
  const min = limit(quote?.min_limit), max = limit(quote?.max_limit)
  if (min !== null && amount < min) return `Your saved bank or payout method accepts $${min.toFixed(2)} or more per withdrawal. Nothing was taken from your wallet.`
  if (max !== null && amount > max) return `Your saved bank or payout method accepts up to $${max.toFixed(2)} per withdrawal. Nothing was taken from your wallet.`
  if (amount < NEEDS_CONFIRMED_LIMIT_BELOW && (min === null || !quote?.standard)) return `Whop could not confirm that your saved bank accepts a withdrawal this small. Try $${NEEDS_CONFIRMED_LIMIT_BELOW.toFixed(2)} or more. Nothing was taken from your wallet.`
  return null
}

/** A quote may be submitted only while it is valid and only if it is for exactly this withdrawal; otherwise null. */
export function payoutQuoteToken(raw: unknown, amount: number | string, methodId: string, now = Date.now()): string | null {
  const q = raw as Record<string, unknown> | null
  const usd = (v: unknown) => typeof v !== 'object' || v === null || !('currency' in v) || String((v as { currency: unknown }).currency).toLowerCase() === 'usd'
  if (!q || typeof q.quote_token !== 'string' || !q.quote_token || typeof q.expires_at !== 'string') return null
  const gross = cents(q.amount), fee = cents(q.fee), net = cents(q.net_amount), destination = cents(q.destination_amount)
  if (gross === null || fee === null || net === null || destination === null || ![q.amount, q.fee, q.net_amount].every(usd)) return null
  const right = gross === cents(amount) && fee >= 0 && net > 0 && destination > 0 && Math.abs(gross - fee - net) <= 1
    && (q.payout_method_id === undefined || q.payout_method_id === methodId) && Date.parse(q.expires_at) > now
  return right ? q.quote_token : null
}

export type WhopCall = (path: string, init?: { method?: string; headers?: Record<string, string>; body?: string }) => Promise<unknown>
/** The Whop endpoints the settlement rules use. `call` must throw an error carrying the HTTP `status` when Whop refuses. */
export function whopProvider(call: WhopCall, companyId: string): PayoutProvider {
  const search = async (path: string, params: Record<string, string>, match: (row: Record<string, unknown>) => boolean) => {
    let cursor: string | undefined
    for (let page = 0; page < 10; page++) {
      const q = new URLSearchParams({ ...params, first: '100' })
      if (cursor) q.set('after', cursor)
      const r = await call(`${path}?${q}`) as { data?: unknown; page_info?: { has_next_page?: boolean; end_cursor?: unknown } } | null
      if (!Array.isArray(r?.data)) throw new UnknownResponse('Whop returned an unrecognised list')
      const hit = (r.data as Record<string, unknown>[]).find(match)
      if (hit) return hit
      if (!r.page_info?.has_next_page) return null
      const next = r.page_info.end_cursor
      if (typeof next !== 'string' || next === cursor) throw new UnknownResponse('Whop list could not be read to the end')
      cursor = next
    }
    throw new UnknownResponse('Too many Whop records to search safely')
  }
  const since = (w: Withdrawal) => new Date(new Date(w.requested_at).getTime() - 5 * 60_000).toISOString()
  const mine = (w: Withdrawal) => (row: Record<string, unknown>) => (row.metadata as Record<string, unknown> | undefined)?.payout_request_id === w.id
  const post = (key: string, body: unknown) => ({ method: 'POST', headers: { 'Idempotency-Key': key }, body: JSON.stringify(body) })
  return {
    createTransfer: async (w, accountId) => parseTransfer(await call('/transfers', post(`wd-${w.id}`, { type: 'balance', amount: Number(w.amount), currency: 'usd', origin_id: companyId, destination_id: accountId, idempotence_key: `wd-${w.id}`, notes: 'FrustFreeOps withdrawal', metadata: { payout_request_id: w.id } }))),
    findTransfer: async (w, accountId) => { const hit = await search('/transfers', { origin_id: companyId, destination_id: accountId, created_after: since(w) }, mine(w)); return hit ? parseTransfer(hit) : null },
    getTransfer: async id => parseTransfer(await call(`/transfers/${encodeURIComponent(id)}`)),
    createPayout: async (w, accountId, methodId) => {
      const quote = await call('/payouts/quotes', post(`wdq-${w.id}`, { account_id: accountId, amount: Number(w.amount), currency: 'usd', payout_method_id: methodId }))
      const token = payoutQuoteToken(quote, w.amount, methodId)
      if (!token) throw new UnknownResponse('Whop returned no usable payout quote')
      return parsePayout(await call('/payouts', post(`wdp-${w.id}`, { account_id: accountId, amount: Number(w.amount), currency: 'usd', payout_method_id: methodId, quote_token: token, metadata: { payout_request_id: w.id }, notes: 'FrustFreeOps withdrawal' })))
    },
    findPayout: async (w, accountId) => { const hit = await search('/payouts', { account_id: accountId, created_after: since(w) }, mine(w)); return hit ? parsePayout(hit) : null },
    getPayout: async (id, accountId) => parsePayout(await call(`/payouts/${encodeURIComponent(id)}?account_id=${encodeURIComponent(accountId)}`)),
    recover: async (w, accountId) => parseTransfer(await call('/transfers', post(`wdr-${w.id}`, { type: 'balance', amount: Number(w.amount), currency: 'usd', origin_id: accountId, destination_id: companyId, idempotence_key: `wdr-${w.id}`, notes: 'Failed withdrawal returned', metadata: { payout_return_id: w.id } }))),
  }
}

export type Rpc = (fn: string, args: Record<string, unknown>) => PromiseLike<{ data: unknown; error: { message: string } | null }>
/** Database writes for a withdrawal. Every database error is thrown, never swallowed. */
export function payoutStore(rpc: Rpc): PayoutStore {
  const run = async (fn: string, args: Record<string, unknown>) => {
    const { data, error } = await rpc(fn, args)
    if (error || !data) throw new StoreError(error?.message ?? 'The withdrawal record was not returned')
    return data as Withdrawal
  }
  return {
    apply: (id, to, refs = {}, reason = null) => run('payout_apply_internal', { _id: id, _to: to, _refs: refs, _reason: reason }),
    flag: (id, reason, providerStatus = null) => run('payout_flag_internal', { _id: id, _reason: reason, _provider_status: providerStatus }),
  }
}

type Log = (message: string) => void
const RETURNED_NOTE = 'Your bank returned this payout. The money is in your Whop payout balance while our team reviews it.'
const IN_WHOP_NOTE = 'Funds reached your Whop payout balance, but the bank payout could not start automatically.'

/** Steps 3 and 4 of a withdrawal, after the amount was reserved: platform → worker transfer, then the bank payout. */
export async function sendWithdrawal(w: Withdrawal, accountId: string, methodId: string, provider: PayoutProvider, store: PayoutStore, log: Log = () => {}): Promise<FlowResult> {
  const unrecorded = (what: string, refs: string): FlowResult => {
    // The provider references are kept in the function log so the withdrawal can be reconciled from them.
    log(`RECONCILE withdrawal ${w.id} ${refs}: ${what}`)
    return { http: 500, body: { error: `${what} Do not withdraw this amount again; our team will settle it.`, reference: w.id } }
  }
  // Whop confirmed nothing moved: the reservation is released, once.
  const release = async (note: string, reason: string, providerStatus: string, transferId: string | null): Promise<FlowResult> => {
    try {
      const r = await store.apply(w.id, 'failed', { transfer_id: transferId, provider_status: providerStatus, note }, reason)
      if (r.status === 'failed') return { http: 502, body: { error: `Withdrawal failed and your balance was returned: ${reason}` } }
    } catch { /* reported below */ }
    return unrecorded('The withdrawal was not sent, but your balance could not be returned automatically.', `transfer ${transferId ?? 'none'}`)
  }
  // The outcome is unknown: the reservation stays, nothing is sent again and finance staff are told.
  const hold = async (reason: string, providerStatus: string, transferId: string | null): Promise<FlowResult> => {
    try { await store.apply(w.id, 'manual_review', { transfer_id: transferId, provider_status: providerStatus }, reason) }
    catch { log(`RECONCILE withdrawal ${w.id} transfer ${transferId ?? 'unknown'}: ${reason}`) }
    return { http: 202, body: { status: 'review', warning: 'We could not confirm this withdrawal with Whop. The amount stays reserved while our team settles it; please do not withdraw it again.' } }
  }

  let transfer: Transfer | null = null
  try { transfer = await provider.createTransfer(w, accountId) }
  catch (e) {
    const c = classifyProviderError(e)
    if (c.outcome === 'rejected') return release(`Transfer could not be started (${c.reason}); balance returned to wallet.`, c.reason, 'transfer:rejected', null)
    let asked = true
    try { transfer = await provider.findTransfer(w, accountId) } catch { asked = false }
    if (!transfer) return hold(`Transfer outcome unknown (${c.reason}). ${asked ? 'Whop shows no matching transfer yet.' : 'Whop could not be asked.'}`, asked ? 'transfer:not_found' : 'transfer:unknown', null)
  }
  if (transfer.status === 'failed') return release('Whop transfer failed; balance returned to wallet.', 'Whop reports the transfer failed', 'transfer:failed', transfer.id)

  let payout: Payout | null = null, issue = ''
  try { payout = await provider.createPayout(w, accountId, methodId) }
  catch (e) {
    const c = classifyProviderError(e)
    issue = c.outcome === 'rejected' ? `Bank payout not started (${c.reason}).` : `Bank payout outcome unknown (${c.reason}).`
    if (c.outcome === 'uncertain') { try { payout = await provider.findPayout(w, accountId) } catch { /* stays unknown, flagged below */ } }
  }
  const providerStatus = payout ? `payout:${payout.status}` : `transfer:${transfer.status}`
  const refs = { transfer_id: transfer.id, payout_id: payout?.id ?? null, provider_status: providerStatus, note: payout ? null : IN_WHOP_NOTE }
  const sent = `transfer ${transfer.id} payout ${payout?.id ?? 'none'}`
  let row: Withdrawal | null = null
  for (let attempt = 0; attempt < 2 && !row; attempt++) { try { row = await store.apply(w.id, 'processing', refs) } catch { /* retried once, then reported */ } }
  if (!row || row.status !== 'processing') return unrecorded('Your withdrawal was sent, but we could not record it.', sent)
  if (!payout) {
    try { await store.flag(w.id, `${issue} Funds are in the professional's Whop balance.`, providerStatus) } catch { log(`RECONCILE withdrawal ${w.id} ${sent}: ${issue}`) }
    return { http: 200, body: { status: 'processing', warning: 'Funds are in your Whop payout balance; the bank transfer could not start automatically.' } }
  }
  return { http: 200, body: { status: 'processing', payout_id: payout.id } }
}

/** A payout failed or was reversed: confirm it with Whop, pull the funds back to the platform, then return the wallet once. */
export async function recoverFunds(w: Withdrawal, accountId: string | null, provider: PayoutProvider, store: PayoutStore): Promise<FlowResult> {
  const escalate = async (reason: string, recoveryId: string | null = null): Promise<FlowResult> => {
    await store.apply(w.id, 'manual_review', { recovery_id: recoveryId, note: RETURNED_NOTE }, reason)
    return { http: 200, body: { ok: true, review: true, finding: reason } }
  }
  const retryLater = async (reason: string): Promise<FlowResult> => {
    await store.flag(w.id, reason)
    return { http: 503, body: { error: 'Not confirmed yet', finding: reason } }
  }
  if (!accountId || !w.whop_payout_id) return escalate('There is no Whop account or payout reference to recover the funds from.')
  let payout: Payout
  try { payout = await provider.getPayout(w.whop_payout_id, accountId) }
  catch (e) { return retryLater(`The reversal could not be confirmed with Whop (${classifyProviderError(e).reason}).`) }
  if (payoutOutcome(payout.status) !== 'failed') return escalate(`Whop does not confirm the reversal: the payout is ${payout.status}.`)
  if (payout.amount !== null && payout.amount !== cents(w.amount)) return escalate('Whop reports a different payout amount than was requested.')
  if (payout.status === 'reversed' && !payout.fundsReturned) {
    await store.flag(w.id, "Whop has not yet returned the reversed funds to the professional's Whop balance.", 'payout:reversed')
    return { http: 200, body: { ok: true, waiting: true, finding: 'Whop has not returned the reversed funds yet.' } }
  }
  let back: Transfer
  try { back = await provider.recover(w, accountId) }
  catch (e) {
    const c = classifyProviderError(e)
    return c.outcome === 'rejected' ? escalate(`Whop refused the recovery transfer: ${c.reason}`) : retryLater(`Recovery transfer outcome unknown (${c.reason}).`)
  }
  if (back.status === 'failed') return escalate('Whop reports the recovery transfer failed.', back.id)
  if (back.status === 'processing') {
    await store.apply(w.id, 'reversal_pending', { recovery_id: back.id, provider_status: 'recovery:processing' })
    return { http: 200, body: { ok: true, waiting: true, finding: 'Whop is still processing the recovery transfer.' } }
  }
  const r = await store.apply(w.id, 'recovered', { recovery_id: back.id, provider_status: 'recovery:succeeded' }, 'Funds recovered to the platform balance.')
  return { http: 200, body: { ok: true, status: r.status, finding: 'Funds were recovered to the platform and returned to the wallet.' } }
}

export type EventDeps = {
  find(by: { id?: string; payoutId?: string; transferId?: string }): Promise<Withdrawal | null>
  accountFor(workerId: string): Promise<string | null>
  provider: PayoutProvider; store: PayoutStore; now?: () => number
}
const STALE_MS = 10 * 60_000

/** Signed Whop payout.* and transfer.* events. Safe to receive twice, late or out of order. */
export async function handlePayoutEvent(type: string, data: Record<string, unknown>, d: EventDeps): Promise<FlowResult> {
  const md = (data.metadata ?? {}) as Record<string, unknown>
  const ref = (v: unknown) => typeof v === 'string' && UUID.test(v) ? v : undefined
  const eventId = typeof data.id === 'string' ? data.id : undefined
  const ok = (extra: Record<string, unknown> = {}): FlowResult => ({ http: 200, body: { ok: true, ...extra } })
  const ignored: FlowResult = { http: 200, body: { ignored: true } }
  const mismatch = (what: string): FlowResult => ({ http: 400, body: { error: `${what} mismatch` } })
  const { store, provider } = d

  if (type.startsWith('transfer.')) {
    const returnId = ref(md.payout_return_id), requestId = ref(md.payout_request_id)
    const w = await d.find(returnId ? { id: returnId } : requestId ? { id: requestId } : { transferId: eventId })
    if (!w) return ignored
    if (returnId || (eventId && w.recovery_transfer_id === eventId)) {
      // The recovery transfer (worker → platform) settled.
      if (w.status !== 'reversal_pending') return ignored
      if (w.recovery_transfer_id && eventId && w.recovery_transfer_id !== eventId) return mismatch('Transfer')
      if (type === 'transfer.failed') { await store.apply(w.id, 'manual_review', { recovery_id: eventId ?? null, note: RETURNED_NOTE }, 'Whop reports the recovery transfer failed.'); return ok({ review: true }) }
      if (type !== 'transfer.completed' || !eventId) return ignored
      let t: Transfer
      try { t = await provider.getTransfer(eventId) } catch { return { http: 503, body: { error: 'Recovery not confirmed yet' } } }
      if (t.status !== 'succeeded') { await store.flag(w.id, 'Whop does not confirm the recovery transfer.'); return ok({ flagged: true }) }
      await store.apply(w.id, 'recovered', { recovery_id: eventId, provider_status: 'recovery:succeeded' }, 'Funds recovered to the platform balance.')
      return ok()
    }
    if (w.whop_transfer_id && eventId && w.whop_transfer_id !== eventId) return mismatch('Transfer')
    if (type === 'transfer.failed') {
      if (!['pending', 'processing', 'manual_review'].includes(w.status)) return ignored
      if (w.whop_payout_id) { await store.flag(w.id, 'Whop reported the transfer failed after a bank payout was started.', 'transfer:failed'); return ok({ flagged: true }) }
      if (eventId) {
        let t: Transfer
        try { t = await provider.getTransfer(eventId) } catch { return { http: 503, body: { error: 'Transfer failure not confirmed yet' } } }
        if (t.status !== 'failed') return ignored
      }
      await store.apply(w.id, 'failed', { transfer_id: eventId ?? null, provider_status: 'transfer:failed', note: 'Whop transfer failed; balance returned to wallet.' }, 'Whop reports the transfer failed')
      return ok()
    }
    if (type === 'transfer.completed') {
      if (w.wallet_restored_at) { await store.flag(w.id, 'Whop reports this transfer completed after the balance was returned to the wallet. The funds may now be in both places.', 'transfer:succeeded'); return ok({ flagged: true }) }
      const stale = (d.now?.() ?? Date.now()) - Date.parse(w.requested_at) > STALE_MS
      if ((w.status === 'manual_review' && !w.whop_payout_id) || (w.status === 'pending' && stale)) {
        await store.apply(w.id, 'processing', { transfer_id: eventId ?? null, provider_status: 'transfer:succeeded', note: IN_WHOP_NOTE })
        await store.flag(w.id, "Whop confirms the transfer, but no bank payout is recorded. Funds are in the professional's Whop balance.", 'transfer:succeeded')
        return ok({ flagged: true })
      }
    }
    return ignored
  }

  const requestId = ref(md.payout_request_id)
  const w = await d.find(requestId ? { id: requestId } : { payoutId: eventId })
  if (!w) return ignored
  if (w.whop_payout_id && eventId && w.whop_payout_id !== eventId && data.payout_request_id !== w.whop_payout_id) return mismatch('Payout')
  const amount = cents(data.amount)
  if (amount !== null && amount !== cents(w.amount)) { await store.flag(w.id, 'A Whop payout event carried a different amount than this withdrawal.'); return ok({ flagged: true }) }
  const reversed = type === 'payout.reversed'
  const providerStatus = `payout:${reversed ? 'reversed' : String(data.status ?? 'unknown')}`
  const outcome = reversed ? 'failed' : payoutOutcome(data.status)
  const refs = { payout_id: eventId ?? null, provider_status: providerStatus }
  // Not yet recorded as sent: the withdraw function was interrupted, or the transfer outcome was unknown.
  const early = w.status === 'pending' || (w.status === 'manual_review' && !w.whop_payout_id)
  if (outcome === 'processing') {
    if (early || w.status === 'processing') await store.apply(w.id, 'processing', refs)
    return ok()
  }
  if (outcome === 'completed') {
    // Paid by the bank after the amount was already returned to the wallet: the worker may hold it twice. Balances stay untouched.
    if (w.wallet_restored_at || ['failed', 'recovered'].includes(w.status)) { await store.flag(w.id, 'Whop reports this payout completed after the balance was returned to the wallet. The professional may have been paid twice.', 'payout:completed'); return ok({ flagged: true }) }
    if (early) await store.apply(w.id, 'processing', refs)
    if (early || w.status === 'processing') await store.apply(w.id, 'completed', refs)
    return ok()
  }
  if (['failed', 'recovered'].includes(w.status) || (w.status === 'manual_review' && w.whop_payout_id)) return ignored
  if (w.status === 'pending') await store.apply(w.id, 'processing', refs)
  const row = w.status === 'reversal_pending' ? w : await store.apply(w.id, 'reversal_pending', refs, reversed ? 'Whop reversed this payout after it was sent.' : 'The bank payout failed.')
  if (row.status !== 'reversal_pending') return ignored
  return recoverFunds(row, await d.accountFor(w.worker_id), provider, store)
}

/** Finance "Check with Whop": reads what Whop holds for a withdrawal and settles it only where Whop's answer is definite. */
export async function reconcileWithdrawal(w: Withdrawal, accountId: string | null, provider: PayoutProvider, store: PayoutStore): Promise<string> {
  if (w.wallet_restored_at || ['failed', 'recovered'].includes(w.status)) return 'This amount was already returned to the wallet. Nothing was changed.'
  if (!accountId) return 'This professional has no Whop account in the current mode, so Whop could not be asked.'
  if (w.status === 'reversal_pending') return String((await recoverFunds(w, accountId, provider, store)).body.finding ?? 'Checked.')
  const transfer = w.whop_transfer_id ? await provider.getTransfer(w.whop_transfer_id) : await provider.findTransfer(w, accountId)
  if (!transfer) {
    await store.flag(w.id, 'Whop shows no transfer for this withdrawal.', 'transfer:not_found')
    return 'Whop shows no transfer for this withdrawal. If it was requested more than a few minutes ago, the amount can be returned to the wallet.'
  }
  if (transfer.status === 'processing') { await store.flag(w.id, 'Whop is still processing the transfer.', 'transfer:processing'); return 'Whop is still processing the transfer. Check again later.' }
  if (transfer.status === 'failed') {
    if (w.whop_payout_id) { await store.flag(w.id, 'Whop reports the transfer failed although a bank payout is recorded.', 'transfer:failed'); return 'Whop reports the transfer failed although a bank payout is recorded. This needs a manual decision.' }
    const r = await store.apply(w.id, 'failed', { transfer_id: transfer.id, provider_status: 'transfer:failed', note: 'Whop transfer failed; balance returned to wallet.' }, 'Whop reports the transfer failed')
    return r.status === 'failed' ? 'Whop confirms the transfer failed. The amount was returned to the wallet.' : 'Whop reports the transfer failed, but this withdrawal could not be released automatically.'
  }
  const payout = w.whop_payout_id ? await provider.getPayout(w.whop_payout_id, accountId) : await provider.findPayout(w, accountId)
  if (!payout) {
    if (w.status !== 'processing') await store.apply(w.id, 'processing', { transfer_id: transfer.id, provider_status: 'transfer:succeeded', note: IN_WHOP_NOTE })
    await store.flag(w.id, "Whop confirms the transfer, but no bank payout exists. Funds are in the professional's Whop balance.", 'transfer:succeeded')
    return "Whop confirms the transfer, but no bank payout exists. The money is in the professional's Whop balance; confirm it as paid, or recover it on Whop before returning it to the wallet."
  }
  const refs = { transfer_id: transfer.id, payout_id: payout.id, provider_status: `payout:${payout.status}` }
  const outcome = payoutOutcome(payout.status)
  if (w.status === 'completed') return outcome === 'completed' ? 'Whop confirms this payout completed.' : `Whop now reports this payout as ${payout.status}. This needs a manual decision.`
  if (w.status === 'pending') await store.apply(w.id, 'processing', refs)
  if (outcome === 'processing') { await store.apply(w.id, 'processing', refs); return 'Whop is still sending this payout to the bank.' }
  if (outcome === 'completed') { const r = await store.apply(w.id, 'completed', refs); return r.status === 'completed' ? 'Whop confirms the payout completed. The withdrawal is marked paid.' : 'Whop confirms the payout completed.' }
  const row = await store.apply(w.id, 'reversal_pending', refs, 'The bank payout failed.')
  return row.status === 'reversal_pending' ? String((await recoverFunds(row, accountId, provider, store)).body.finding ?? 'Checked.') : 'Whop reports the payout failed, but this withdrawal could not be moved automatically.'
}
