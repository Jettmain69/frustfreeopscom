// Which countries' workers may take paid work. Pure rules: no Deno or database imports, so the browser
// (src/lib/payout-country.ts) and the tests use this same file. The database copy is public.payout_country_rule()
// and public.payout_country_status(); country-eligibility.database.test.ts compares them.

/** Whop offers no identity checks here (docs.whop.com/developer/verification/identity-documents, July 2026). */
export const KYC_UNAVAILABLE_COUNTRIES = 'AF BY CU HT IQ IR KP LY MM MZ RU SD SO SS'.split(' ')
/** Whop's sanctioned or restricted countries. A separate provider rule: never merge it with the list above. */
export const SANCTIONED_COUNTRIES = 'AF BY BI CF KM CU CD ER HT IR IQ LS LY MM KP PS PG RU SO SS SD SY VE YE'.split(' ')
/** Ukraine is restricted by region only, never as a whole country. */
export const UKRAINE_RESTRICTED_REGIONS = ['crimea', 'autonomous republic of crimea', 'sevastopol', 'donetsk', 'luhansk', 'zaporizhzhia', 'kherson']

export const ELIGIBILITY = ['eligible', 'kyc_unavailable', 'sanctioned', 'region_restricted', 'region_needed', 'payout_unavailable', 'verification_unavailable', 'country_missing'] as const
export type Eligibility = typeof ELIGIBILITY[number]
/** Confirmed restrictions. A failed check or missing details are not restrictions. */
export const RESTRICTED: Eligibility[] = ['kyc_unavailable', 'sanctioned', 'region_restricted', 'region_needed', 'payout_unavailable']
export const isRestricted = (value: unknown) => RESTRICTED.includes(value as Eligibility)

export const normaliseCountry = (country: unknown) => typeof country === 'string' ? country.trim().toUpperCase() : ''

/** Every fixed rule that applies; an empty list means the fixed rules allow this place. */
export function countryRule(country: unknown, state: unknown): Eligibility[] {
  const code = normaliseCountry(country)
  if (!/^[A-Z]{2}$/.test(code)) return ['country_missing']
  const reasons: Eligibility[] = []
  if (KYC_UNAVAILABLE_COUNTRIES.includes(code)) reasons.push('kyc_unavailable')
  if (SANCTIONED_COUNTRIES.includes(code)) reasons.push('sanctioned')
  if (code === 'UA') {
    const region = typeof state === 'string' ? state.trim().toLowerCase() : ''
    if (!region) reasons.push('region_needed')
    else if (UKRAINE_RESTRICTED_REGIONS.includes(region)) reasons.push('region_restricted')
  }
  return reasons
}

export type DocumentType = 'id_card' | 'drivers' | 'residence_permit' | 'passport'
const DOCUMENT_EXCEPTIONS: Record<string, DocumentType[]> = {
  AD: ['drivers', 'residence_permit', 'passport'], AI: ['drivers', 'passport'], AQ: ['passport'], AS: ['drivers', 'passport'],
  CC: ['id_card', 'passport'], CK: ['drivers', 'passport'], CX: ['drivers', 'passport'], EH: ['passport'], ER: ['id_card', 'passport'],
  FK: ['passport'], FM: ['drivers', 'residence_permit', 'passport'], FO: ['drivers', 'passport'], GF: ['id_card', 'residence_permit', 'passport'],
  GL: ['drivers', 'passport'], HM: ['passport'], KY: ['drivers', 'passport'], MS: ['drivers', 'residence_permit', 'passport'], NF: ['passport'],
  PM: ['id_card', 'passport'], SH: ['passport'], SJ: ['passport'], TF: ['passport'], TK: ['drivers', 'passport'], TV: ['drivers', 'passport'],
  VA: ['passport'], WF: ['id_card', 'passport'], YT: ['id_card', 'passport'],
}
const NO_RESIDENCE_PERMIT = 'AG AW BB BF BI BL BZ CV CW DM GG GI GN GS GU GY IM IO JE KI KM LC LR MF ML MP MQ MU NC NR NU NZ PF PG PN PR PS PW SB SC SM SR ST SX SY SZ TC TL TO VC VI WS'.split(' ')
export const DOCUMENT_LABELS: Record<DocumentType, string> = { id_card: 'National identity card', drivers: 'Driving licence', residence_permit: 'Residence permit', passport: 'Passport' }
/** Information for the worker only. Whop reviews the document and its decision is final. */
export function acceptedDocuments(country: unknown): DocumentType[] {
  const code = normaliseCountry(country)
  if (!/^[A-Z]{2}$/.test(code) || KYC_UNAVAILABLE_COUNTRIES.includes(code)) return []
  return DOCUMENT_EXCEPTIONS[code] ?? (NO_RESIDENCE_PERMIT.includes(code) ? ['id_card', 'drivers', 'passport'] : ['id_card', 'drivers', 'residence_permit', 'passport'])
}

/** Identity states Whop reports. An unknown one waits as pending; only 'approved' ever counts as approval. */
export const VERIFICATION_STATUSES = ['not_started', 'pending', 'processing', 'manual_review', 'action_required', 'approved', 'rejected']
export function verificationStatus(raw: unknown): string {
  if (raw === undefined || raw === null || raw === '') return 'not_started'
  return typeof raw === 'string' && VERIFICATION_STATUSES.includes(raw) ? raw : 'pending'
}

// ---- Reading Whop's lists -------------------------------------------------------------------------------------

/** Performs one authorised GET. It must reject on any HTTP error or timeout. */
export type WhopGet = (path: string) => Promise<unknown>
/** The answer could not be read completely, so it proves nothing about the country or the worker. */
export class IncompleteAnswer extends Error {}
export const PAGE_SIZE = 100
export const MAX_PAGES = 20

type Row = Record<string, unknown>
const isRow = (value: unknown): value is Row => typeof value === 'object' && value !== null && !Array.isArray(value)

async function within<T>(work: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined
  try { return await Promise.race([work, new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new IncompleteAnswer('timeout')), ms) })]) }
  finally { clearTimeout(timer) }
}

/** Reads every page or throws IncompleteAnswer: a partial list is never treated as a full one. */
export async function readAllPages(get: WhopGet, path: string, timeoutMs = 25_000): Promise<Row[]> {
  const rows: Row[] = [], seen = new Set<string>(), deadline = Date.now() + timeoutMs
  let after: string | null = null
  for (let page = 0; page < MAX_PAGES; page++) {
    const left = deadline - Date.now()
    if (left <= 0) throw new IncompleteAnswer('timeout')
    let body: unknown
    try { body = await within(get(`${path}&first=${PAGE_SIZE}${after ? `&after=${encodeURIComponent(after)}` : ''}`), left) }
    catch (e) { throw e instanceof IncompleteAnswer ? e : new IncompleteAnswer('request failed') }
    if (!isRow(body) || !Array.isArray(body.data) || !body.data.every(isRow) || !isRow(body.page_info) || typeof body.page_info.has_next_page !== 'boolean') throw new IncompleteAnswer('malformed answer')
    rows.push(...body.data)
    if (!body.page_info.has_next_page) return rows
    const next = body.page_info.end_cursor
    if (typeof next !== 'string' || !next || seen.has(next)) throw new IncompleteAnswer('repeated page')
    seen.add(next)
    after = next
  }
  throw new IncompleteAnswer('too many pages')
}

export type MethodSummary = {
  total: number; has_any: boolean; has_bank: boolean
  /** How many methods Whop lists per kind, for example { bank_deposit: 475, cryptocurrency: 20 }. */
  delivery_types: Record<string, number>
  standard: boolean; instant: boolean
  /** From an example $100 quote; empty when Whop gave none. Never used to decide eligibility. */
  currencies: string[]; example_fees: { min: number; max: number } | null
  /** What Whop asks for with one listed method; each bank can differ. */
  required_fields: string[]
}
export const EXAMPLE_AMOUNT = 100
const EXTRAS_MS = 6_000

const currenciesAndFees = (rows: Row[]) => {
  const quotes = rows.flatMap(r => Array.isArray(r.quotes) ? r.quotes.filter(isRow) : [])
  const fees = quotes.map(q => isRow(q.standard) ? q.standard.fee : isRow(q.instant) ? q.instant.fee : null).filter((f): f is number => typeof f === 'number' && Number.isFinite(f))
  return {
    currencies: [...new Set(quotes.map(q => String(q.destination_currency ?? '').toUpperCase()).filter(c => /^[A-Z0-9]{3,10}$/.test(c)))].sort(),
    example_fees: fees.length ? { min: Math.min(...fees), max: Math.max(...fees) } : null,
  }
}

export function summariseMethods(rows: Row[], quoted: Row[] = [], fields: string[] = []): MethodSummary {
  const delivery_types: Record<string, number> = {}
  for (const row of rows) {
    if (typeof row.id !== 'string' || typeof row.delivery_type !== 'string' || !row.delivery_type) throw new IncompleteAnswer('malformed method')
    delivery_types[row.delivery_type] = (delivery_types[row.delivery_type] ?? 0) + 1
  }
  return {
    total: rows.length, has_any: rows.length > 0, has_bank: (delivery_types.bank_deposit ?? 0) > 0, delivery_types,
    standard: rows.some(r => r.supports_standard_delivery === true), instant: rows.some(r => r.supports_instant_delivery === true),
    ...currenciesAndFees(quoted), required_fields: fields,
  }
}

/** Whop's full list for a country. The example quote and required details are extras: without them the answer still stands. */
export async function readCountryMethods(get: WhopGet, accountId: string, country: string): Promise<MethodSummary> {
  const path = `/payouts/supported_methods?account_id=${encodeURIComponent(accountId)}&country=${encodeURIComponent(country)}`
  const rows = await readAllPages(get, path)
  if (!rows.length) return summariseMethods(rows)
  let quoted: Row[] = [], fields: string[] = []
  try {
    const example = rows.find(r => r.delivery_type === 'bank_deposit') ?? rows[0]
    const page = await within(get(`${path}&first=${PAGE_SIZE}&amount=${EXAMPLE_AMOUNT}&currency=usd`), EXTRAS_MS)
    if (isRow(page) && Array.isArray(page.data)) quoted = page.data.filter(isRow)
    const quote = quoted.find(r => r.id === example.id)?.quotes
    const currency = Array.isArray(quote) && isRow(quote[0]) ? String(quote[0].destination_currency ?? '') : ''
    if (currency) {
      const detail = await within(get(`${path}&first=1&amount=${EXAMPLE_AMOUNT}&currency=usd&supported_payout_method_id=${encodeURIComponent(String(example.id))}&destination_currency=${encodeURIComponent(currency)}`), EXTRAS_MS)
      const row = isRow(detail) && Array.isArray(detail.data) ? detail.data.filter(isRow).find(r => r.id === example.id) : null
      if (row && Array.isArray(row.required_fields)) fields = row.required_fields.filter(isRow).filter(f => f.required === true && typeof f.label === 'string').map(f => String(f.label).slice(0, 80)).slice(0, 20)
    }
  } catch { /* The list itself was read in full. */ }
  return summariseMethods(rows, quoted, fields)
}

/** The only saved-method states that count. Any other, missing or new state is refused, for paid work and withdrawals alike. */
export const USABLE_METHOD_STATUSES = ['created', 'active']
export const usableMethod = (method: { id?: unknown; status?: unknown; bank_verification_state?: unknown; unavailable_reason?: unknown; needs_plaid_reconnect?: unknown }) =>
  method.bank_verification_state !== 'broken' && method.unavailable_reason == null && method.needs_plaid_reconnect !== true &&
  typeof method.id === 'string' && method.id.trim() !== '' && typeof method.status === 'string' && USABLE_METHOD_STATUSES.includes(method.status)
/** The method a withdrawal is sent to: the worker's default when it is usable. */
export type PayoutMethod = { id: string; is_default?: boolean; status?: string }
export const pickPayoutMethod = (methods: PayoutMethod[]) => {
  const usable = methods.filter(usableMethod)
  return usable.find(m => m.is_default === true) ?? usable[0] ?? null
}
/** Whether the worker has a usable saved method. Throws IncompleteAnswer when Whop could not say. */
export const readSavedMethod = async (get: WhopGet, accountId: string) => Boolean(await readPayoutDestination(get, accountId))

// Whop scopes the list by account_id. A method normally has no owner field.
export async function readPayoutDestination(get: WhopGet, accountId: string) {
  if (!/^biz_[A-Za-z0-9]+$/.test(accountId)) throw new IncompleteAnswer('invalid account')
  const rows = await readAllPages(get, `/payouts/methods?account_id=${encodeURIComponent(accountId)}&include_recipients=false`)
  const seen = new Set<string>()
  for (const row of rows) {
    if (row.recipient != null || ('account_id' in row && row.account_id !== accountId) ||
        ('account' in row && (!isRow(row.account) || row.account.id !== accountId))) throw new IncompleteAnswer('wrong account')
    if (typeof row.id !== 'string') continue
    if (seen.has(row.id)) throw new IncompleteAnswer('duplicate destination')
    seen.add(row.id)
  }
  const valid = rows.filter(usableMethod) as PayoutMethod[]
  if (valid.filter(m => m.is_default === true).length > 1) throw new IncompleteAnswer('ambiguous default')
  return pickPayoutMethod(valid)
}

// ---- Remembered answers and the decision ----------------------------------------------------------------------

const MINUTE = 60_000, HOUR = 60 * MINUTE
export const FRESH_MS = 24 * HOUR
/** A failed check may lean on the last complete answer for this long. payout_country_status() uses the same 7 days. */
export const STALE_LIMIT_MS = 7 * 24 * HOUR
export const FAILURE_RETRY_MS = 5 * MINUTE
export const RECHECK_GAP_MS = MINUTE

export type CountryAnswer = { country: string; methods: MethodSummary | null; has_any: boolean | null; has_bank: boolean | null; last_outcome: string; answered_at: string | null; expires_at: string | null; attempted_at: string }
const at = (value: string | null | undefined) => value ? Date.parse(value) : NaN

/** Whether to ask Whop now. `recheck` is the worker's "Try again": it skips the 24-hour rest, but never more than once a minute. */
export function shouldAskWhop(row: CountryAnswer | null, recheck: boolean, now = Date.now()): boolean {
  if (!row) return true
  const sinceAttempt = now - at(row.attempted_at)
  if (recheck) return !(sinceAttempt < RECHECK_GAP_MS)
  if (at(row.expires_at) > now) return false
  return row.last_outcome === 'answered' || !(sinceAttempt < FAILURE_RETRY_MS)
}
/** The last complete answer, unless it is too old to rely on. */
export const usableAnswer = (row: CountryAnswer | null, now = Date.now()) => row && row.has_any !== null && now - at(row.answered_at) < STALE_LIMIT_MS ? row : null

export type Decision = { eligibility: Eligibility; reasons: Eligibility[] }
/** Fixed rules first: Whop's list includes payout methods for some countries where it offers no identity checks. */
export function decideEligibility(country: unknown, state: unknown, row: CountryAnswer | null, now = Date.now()): Decision {
  const reasons = countryRule(country, state)
  if (reasons.length) return { eligibility: reasons[0], reasons }
  const answer = usableAnswer(row, now)
  const eligibility: Eligibility = !answer ? 'verification_unavailable' : answer.has_any ? 'eligible' : 'payout_unavailable'
  return { eligibility, reasons: eligibility === 'eligible' ? [] : [eligibility] }
}

export const ELIGIBILITY_MESSAGES: Record<Eligibility, { title: string; body: string }> = {
  eligible: { title: 'Paid work is supported in your country', body: 'Whop offers identity checks and at least one way to pay you in your country.' },
  kyc_unavailable: { title: 'Paid freelance work is not supported in your country', body: 'Whop, our payout provider, does not offer identity checks in your country, so we cannot set up paid freelance work for you. You can still browse tasks.' },
  sanctioned: { title: 'Paid freelance work is not supported in your country', body: 'Whop, our payout provider, does not support payouts in your country because of international restrictions, so we cannot set up paid freelance work for you. You can still browse tasks.' },
  region_restricted: { title: 'Paid freelance work is not supported in your region', body: 'Whop, our payout provider, does not support payouts in your region because of international restrictions. Other regions of Ukraine are supported. If your region is wrong, contact Support.' },
  region_needed: { title: 'We need your region first', body: 'Payouts in Ukraine depend on the region, and your account has none saved. Contact Support to add it, then come back to finish your payout details.' },
  payout_unavailable: { title: 'No payout method in your country right now', body: 'Whop, our payout provider, currently lists no way to send money to your country, so paid work and withdrawals cannot be enabled. This can change, so you can check again later.' },
  verification_unavailable: { title: 'We could not check your country just now', body: 'Whop did not answer our check. This is temporary and nothing has been decided about your account. Please try again in a few minutes.' },
  country_missing: { title: 'We need your country first', body: 'Your account has no country saved, so we cannot check payouts yet. Add your country when asked, or contact Support.' },
}
