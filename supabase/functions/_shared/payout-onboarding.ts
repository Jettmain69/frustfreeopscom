// Worker payout onboarding: country check, Whop account, identity status and saved payout method.
// Pure flow over a store and a Whop client, so src/lib/payout-onboarding.test.ts can prove what is and is not sent.
import { accountOwnershipError, identityStatus, payoutsEnabled, type WhopAccount } from './whop-clearance.ts'
import {
  acceptedDocuments, countryRule, decideEligibility, ELIGIBILITY_MESSAGES, FRESH_MS, IncompleteAnswer, normaliseCountry, readCountryMethods, readPayoutDestination,
  shouldAskWhop, usableAnswer, type CountryAnswer, type Decision, type WhopGet,
} from './whop-country-eligibility.ts'

export type WorkerRow = {
  country: string | null; state: string | null; whop_account_id: string | null; whop_account_environment: string; whop_live_account_confirmed: boolean
  whop_verification_status: string; payout_method_saved_at: string | null; payout_account_state?: string
}
type CountryWrite = Pick<CountryAnswer, 'country' | 'last_outcome' | 'attempted_at'> & Partial<CountryAnswer>
export type OnboardingStore = {
  verified: (userId: string) => Promise<boolean>
  worker: (userId: string) => Promise<WorkerRow | null>
  saveWorker: (userId: string, fields: Record<string, unknown>, version: number, account: string | null) => Promise<boolean>
  country: (code: string) => Promise<CountryAnswer | null>
  /** Writes only the given fields, so a failed check keeps the last complete answer. */
  saveCountry: (row: CountryWrite) => Promise<void>
  staleCountries: (limit: number) => Promise<string[]>
  check: (user: string, account: string | null, operation: 'begin' | 'event' | 'delete' | 'adopt' | 'finish' | 'empty',
    version?: number, fields?: Record<string, unknown>) => Promise<number | null>
}

type DbResult = PromiseLike<{ data: unknown; error: unknown }>
// deno-lint-ignore no-explicit-any -- the Supabase query builder is only used through the calls below
type Db = { from: (table: string) => any; rpc: (name: string, args: Record<string, unknown>) => PromiseLike<{ data?: unknown; error: unknown }> } // eslint-disable-line @typescript-eslint/no-explicit-any
const WORKER_COLUMNS = 'country,state,whop_account_id,whop_account_environment,whop_live_account_confirmed,whop_verification_status,payout_method_saved_at,payout_account_state'
/** The store used by the functions. `db` must be the service-role client: nobody else can write these records. */
export function onboardingStore(db: Db): OnboardingStore {
  const run = async (query: DbResult, message: string) => { const { data, error } = await query; if (error) throw new Error(message); return data }
  return {
    worker: async id => await run(db.from('profiles').select(WORKER_COLUMNS).eq('user_id', id).maybeSingle(), 'Your account could not be read') as WorkerRow | null,
    verified: async id => {
      const { data, error } = await db.rpc('worker_payout_verified', { _user_id: id })
      return !error && data === true
    },
    saveWorker: async (id, fields, version, account) => {
      const { data, error } = await db.rpc('worker_payout_check', {
        _worker: id, _account: account, _version: version, _operation: 'country', _fields: fields,
      })
      if (error) throw new Error('Country verification could not be recorded')
      return data === version
    },
    country: async code => await run(db.from('payout_country_checks').select('*').eq('country', code).maybeSingle(), 'The country check could not be read') as CountryAnswer | null,
    saveCountry: async row => { await run(db.from('payout_country_checks').upsert(row), 'The country check could not be saved') },
    staleCountries: async limit => ((await run(db.from('payout_country_checks').select('country').lt('expires_at', new Date().toISOString()).order('answered_at').limit(limit), 'Country checks could not be read')) as { country: string }[]).map(r => r.country),
    check: async (user, account, operation, version = 0, fields = {}) => {
      const { data, error } = await db.rpc('worker_payout_check', {
        _worker: user, _account: account, _operation: operation, _version: version, _fields: fields,
      })
      if (error) throw new Error('Payout check could not be recorded')
      return typeof data === 'number' && Number.isSafeInteger(data) ? data : null
    },
  }
}

/** The remembered answer for a country, asking Whop first when it is due. */
export async function countryAnswer(store: OnboardingStore, get: WhopGet, companyId: string, country: string, recheck = false): Promise<CountryAnswer | null> {
  const code = normaliseCountry(country)
  const row = await store.country(code)
  if (!shouldAskWhop(row, recheck)) return row
  const attempted_at = new Date().toISOString()
  try {
    const methods = await readCountryMethods(get, companyId, code)
    const answer: CountryAnswer = { country: code, methods, has_any: methods.has_any, has_bank: methods.has_bank, last_outcome: 'answered', answered_at: attempted_at, expires_at: new Date(Date.now() + FRESH_MS).toISOString(), attempted_at }
    await store.saveCountry(answer)
    return answer
  } catch (e) {
    if (!(e instanceof IncompleteAnswer)) throw e
    const failed = { country: code, last_outcome: 'unavailable', attempted_at }
    await store.saveCountry(failed)
    return { methods: null, has_any: null, has_bank: null, answered_at: null, expires_at: null, ...row, ...failed }
  }
}

/** Checks the country and region saved on the worker's own account and records the result on it. */
export async function evaluateWorker(store: OnboardingStore, get: WhopGet, companyId: string, userId: string, worker: Pick<WorkerRow, 'country' | 'state' | 'whop_account_id'>, version: number, recheck = false): Promise<Decision & { answer: CountryAnswer | null }> {
  // The fixed rules need no question to Whop.
  const answer = countryRule(worker.country, worker.state).length ? null : await countryAnswer(store, get, companyId, worker.country!, recheck)
  const decision = decideEligibility(worker.country, worker.state, answer)
  const current = await store.saveWorker(userId, { payout_eligibility_status: decision.eligibility, payout_eligibility_reasons: decision.reasons, payout_eligibility_checked_at: new Date().toISOString() }, version, worker.whop_account_id)
  if (!current) throw new Error('Payout check superseded')
  return { ...decision, answer: usableAnswer(answer) }
}

/** Hourly upkeep: keeps answers inside their 7-day limit so an offline worker is not locked out by an old one. */
export async function refreshStaleCountries(store: OnboardingStore, get: WhopGet, companyId: string, limit = 3): Promise<number> {
  let asked = 0
  for (const country of await store.staleCountries(limit)) { await countryAnswer(store, get, companyId, country); asked++ }
  return asked
}

type Whop = (path: string, init?: { method?: string; headers?: Record<string, string>; body?: string }) => Promise<Record<string, unknown>>
type Input = { eventAccount?: string; store: OnboardingStore; whop: Whop; companyId: string; mode: string; userId: string; email: string; action: 'start' | 'status' | 'manage'; recheck?: boolean; origin: string }
type Result = { http: number; body: Record<string, unknown> }

export async function runPayoutOnboarding({ eventAccount, store, whop, companyId, mode, userId, email, action, recheck, origin }: Input): Promise<Result> {
  const get: WhopGet = path => whop(path)
  const worker = await store.worker(userId)
  if (!worker) return { http: 404, body: { error: 'Your account could not be found.' } }
  // Management is separate from onboarding: no profile writes, account creation or money actions.
  if (action === 'manage') {
    if (worker.payout_account_state === 'deleted') return { http: 409, body: { error: 'Whop deleted this account. Contact support before reconnecting.' } }
    const accountId = worker.whop_account_environment === mode ? worker.whop_account_id : null
    if (!accountId) return { http: 200, body: { needs_setup: true } }
    const account = await whop(`/accounts/${encodeURIComponent(accountId)}`) as WhopAccount
    if (accountOwnershipError(account, accountId, companyId, userId)) return { http: 409, body: { error: 'Whop payout account ownership could not be verified.' } }
    const latest = await store.worker(userId)
    if (!latest || latest.whop_account_id !== accountId || latest.whop_account_environment !== mode || latest.payout_account_state === 'deleted') {
      return { http: 409, body: { error: 'Your payout account changed. Please try again.' } }
    }
    const link = await whop('/account_links', { method: 'POST', body: JSON.stringify({ account_id: accountId, refresh_url: `${origin}/payout-setup`, return_url: `${origin}/payout-setup/complete`, use_case: identityStatus(account) === 'approved' ? 'payouts_portal' : 'account_onboarding' }) })
    if (typeof link.url !== 'string' || !link.url.startsWith('https://')) throw new Error('Whop did not return an account link.')
    return { http: 200, body: { url: link.url } }
  }
  const changed = { http: 409, body: { error: 'Your payout status changed. Check again in a moment or contact support if this persists.' } }
  if (eventAccount && (worker.whop_account_id !== eventAccount || worker.whop_account_environment !== mode || !worker.whop_live_account_confirmed)) return changed
  const version = await store.check(userId, worker.whop_account_id, eventAccount ? 'event' : 'begin', 0, {
    country: worker.country, state: worker.state, coordinate: true, reuse: action === 'status' && !recheck,
  })
  if (version === null) return changed
  if (version < 0) {
    // Join the leader through committed evidence. Never perform a second provider lookup.
    for (const delay of [0, 250, 750]) {
      if (delay) await new Promise(resolve => setTimeout(resolve, delay))
      if (await store.verified(userId)) {
        const answer = worker.country ? usableAnswer(await store.country(worker.country)) : null
        return { http: 200, body: { eligibility: 'eligible', reasons: [], message: ELIGIBILITY_MESSAGES.eligible,
          documents: acceptedDocuments(worker.country), methods: answer?.methods ?? null, checked_at: answer?.answered_at ?? null,
          status: 'approved', verified: true, method_saved: true, method_check: 'ok' } }
      }
    }
    return { http: 202, body: { pending: true, verified: false, error: 'A payout check is already in progress. Please check again shortly.' } }
  }
  const { eligibility, reasons, answer } = await evaluateWorker(store, get, companyId, userId, worker, version, recheck)
  const allowed = eligibility === 'eligible'
  const reply = (extra: { status: string; verified: boolean; method_saved: boolean; method_check?: 'ok' | 'unavailable'; url?: string }): Result => ({ http: 200, body: {
    eligibility, reasons, message: ELIGIBILITY_MESSAGES[eligibility], documents: acceptedDocuments(worker.country), methods: answer?.methods ?? null, checked_at: answer?.answered_at ?? null, ...extra,
  } })

  const mine = (account: WhopAccount) => typeof account.id === 'string' && !accountOwnershipError(account, account.id, companyId, userId)
  const adopt = async (id: string) => {
    if (await store.check(userId, worker.whop_account_id, 'adopt', version, { id, mode }) !== version) throw new Error('Payout account changed')
    return id
  }
  let accountId = worker.whop_account_environment === mode ? worker.whop_account_id : null
  if (!accountId && (allowed || worker.whop_account_id)) {
    // An earlier attempt may have created the account without finishing: use that one, never a second account.
    const list = await whop(`/accounts?external_id=${encodeURIComponent(userId)}&first=10`)
    const found = ((list.data ?? []) as WhopAccount[]).filter(mine)
    if (found.length > 1) return { http: 409, body: { error: 'More than one payout account was found for you. Contact support so we can settle it.' } }
    if (found[0]?.id) accountId = await adopt(found[0].id)
  }
  if (!accountId) {
    // Nothing is created on Whop for a worker whose country is restricted or could not be checked.
    if (action === 'status' || !allowed) {
      // No live account exists yet (an old test account does not count), so the check ends here.
      await store.check(userId, worker.whop_account_id, 'empty', version)
      return reply({ status: 'not_started', verified: false, method_saved: false })
    }
    const account = await whop('/accounts', { method: 'POST', headers: { 'Idempotency-Key': `${mode}-worker-${userId}` }, body: JSON.stringify({ email, external_id: userId }) })
    if (typeof account.id !== 'string' || !/^biz_[A-Za-z0-9]+$/.test(account.id)) throw new Error('Whop did not return a payout account.')
    accountId = await adopt(account.id)
  }

  const account = await whop(`/accounts/${encodeURIComponent(accountId)}`) as WhopAccount
  if (accountOwnershipError(account, accountId, companyId, userId)) return { http: 409, body: { error: 'Whop payout account ownership could not be verified.' } }
  const status = identityStatus(account), enabled = payoutsEnabled(account)
  let method: string | undefined, method_check: 'ok' | 'unavailable' = 'ok'
  try {
    method = (await readPayoutDestination(get, accountId))?.status
  } catch (e) {
    if (!(e instanceof IncompleteAnswer)) throw e
    method_check = 'unavailable'
  }
  if (await store.check(userId, accountId, 'finish', version, { identity: status, enabled, method, method_check, mode }) !== version) return changed
  if (eventAccount && method_check === 'unavailable') throw new IncompleteAnswer('Retry method synchronisation')

  const approved = status === 'approved'
  const current = { status, verified: enabled && approved && allowed && Boolean(method) && await store.verified(userId), method_saved: Boolean(method), method_check }
  if (action === 'status' || !allowed || current.verified || (approved && (method_check === 'unavailable' || Boolean(method)))) return reply(current)
  const link = await whop('/account_links', { method: 'POST', body: JSON.stringify({ account_id: accountId, refresh_url: `${origin}/payout-setup`, return_url: `${origin}/payout-setup/complete`, use_case: approved ? 'payouts_portal' : 'account_onboarding' }) })
  if (typeof link.url !== 'string' || !link.url.startsWith('https://')) throw new Error('Whop did not return an onboarding link.')
  return reply({ ...current, url: link.url })
}
