import { beforeEach, describe, expect, it } from 'vitest';
import { refreshStaleCountries, runPayoutOnboarding, type OnboardingStore, type WorkerRow } from '../../supabase/functions/_shared/payout-onboarding';
import type { CountryAnswer } from '../../supabase/functions/_shared/whop-country-eligibility';

// Whop is always simulated here. Every call is recorded, so a test can prove nothing was created or sent.
type Call = { path: string; method: string; body?: string };
const USER = '22222222-2222-4222-8222-222222222222', COMPANY = 'biz_Company', ACCOUNT = 'biz_Worker';
const page = (data: unknown[]) => ({ data, page_info: { has_next_page: false, end_cursor: null } });
let worker: WorkerRow & Record<string, unknown>, countries: Map<string, CountryAnswer>, calls: Call[], holds: boolean[];
let supported: unknown[] | Error, methods: unknown[] | Error, identity: string, exists: boolean;

const store: OnboardingStore = {
  worker: async () => ({ ...worker }),
  saveWorker: async (_id, fields, accountId) => { if (accountId && worker.whop_account_id !== accountId) return false; Object.assign(worker, fields); return true; },
  country: async code => countries.get(code) ?? null,
  saveCountry: async row => { countries.set(row.country, { methods: null, has_any: null, has_bank: null, answered_at: null, expires_at: null, ...countries.get(row.country), ...row }); },
  staleCountries: async limit => [...countries.values()].filter(c => c.expires_at && Date.parse(c.expires_at) < Date.now()).map(c => c.country).slice(0, limit),
  hold: async (_account, _user, active) => { holds.push(active); },
};
const whop = async (path: string, init?: { method?: string; body?: string }): Promise<Record<string, unknown>> => {
  calls.push({ path, method: init?.method ?? 'GET', body: init?.body });
  const list = (value: unknown[] | Error) => { if (value instanceof Error) throw value; return page(value); };
  const account = { id: ACCOUNT, external_id: USER, parent_account: { id: COMPANY }, status: 'active', payouts_enabled: true, verification: { individual: { status: identity } } };
  if (path.startsWith('/payouts/supported_methods')) return list(supported);
  if (path.startsWith('/payouts/methods')) return list(methods);
  if (path.startsWith('/accounts?')) return page(exists ? [account] : []);
  if (path === '/accounts') { exists = true; return account; }
  if (path === `/accounts/${ACCOUNT}`) return account;
  if (path === '/account_links') return { url: 'https://whop.example/onboarding' };
  throw new Error(`Unexpected call ${path}`);
};
const run = async (action: 'start' | 'status', recheck = false) => (await runPayoutOnboarding({ store, whop, companyId: COMPANY, mode: 'live', userId: USER, email: 'worker@example.test', action, recheck, origin: 'https://site.example' })).body;
const posts = () => calls.filter(c => c.method === 'POST');
const linked = (over = {}) => Object.assign(worker, { whop_account_id: ACCOUNT, whop_live_account_confirmed: true, whop_verification_status: identity, ...over });

beforeEach(() => {
  worker = { country: 'IN', state: 'Karnataka', whop_account_id: null, whop_account_environment: 'live', whop_live_account_confirmed: false, whop_verification_status: 'not_started', payout_method_saved_at: null, wallet_balance: 25 };
  countries = new Map(); calls = []; holds = []; exists = false; identity = 'not_started';
  supported = [{ id: 'podst_bank', delivery_type: 'bank_deposit' }]; methods = [];
});

describe('Starting payout setup', () => {
  it.each([['MZ', 'Gaza', 'kyc_unavailable'], ['VE', 'Zulia', 'sanctioned'], ['UA', 'Crimea', 'region_restricted'], ['UA', null, 'region_needed'], [null, null, 'country_missing']])('asks Whop for nothing in %s %s', async (country, state, eligibility) => {
    Object.assign(worker, { country, state });
    expect(await run('start')).toMatchObject({ eligibility, verified: false, status: 'not_started' });
    expect(calls).toEqual([]);
    expect(worker.payout_eligibility_status).toBe(eligibility);
  });
  it('creates nothing where Whop lists no payout method', async () => { worker.country = 'LR'; supported = []; expect(await run('start')).toMatchObject({ eligibility: 'payout_unavailable' }); expect(posts()).toEqual([]); });
  it('creates nothing and rejects nobody when the country check fails', async () => {
    supported = new Error('403');
    expect(await run('start')).toMatchObject({ eligibility: 'verification_unavailable', status: 'not_started' });
    expect(posts()).toEqual([]);
    expect(worker).toMatchObject({ whop_account_id: null, wallet_balance: 25 });
  });
  it('opens identity checks for an eligible worker', async () => {
    expect(await run('start')).toMatchObject({ eligibility: 'eligible', url: 'https://whop.example/onboarding', methods: { has_bank: true } });
    expect(posts().map(c => c.path)).toEqual(['/accounts', '/account_links']);
    expect(JSON.parse(posts()[1].body!).use_case).toBe('account_onboarding');
  });
  it('sends an approved worker without a payout method to add one', async () => {
    identity = 'approved'; linked();
    expect(await run('start')).toMatchObject({ verified: false, method_saved: false, url: 'https://whop.example/onboarding' });
    expect(JSON.parse(posts()[0].body!).use_case).toBe('payouts_portal');
  });
  it('needs no link once everything is in place', async () => {
    identity = 'approved'; linked(); methods = [{ id: 'potk_1', status: 'created' }];
    expect(await run('start')).toMatchObject({ verified: true, method_saved: true });
    expect(worker.payout_method_saved_at).toBeTruthy();
    expect(posts()).toEqual([]);
  });
});

describe('Checking status', () => {
  it.each(['pending', 'processing', 'manual_review', 'action_required', 'rejected'])('passes on %s and keeps paid work closed', async status => {
    identity = status; linked(); methods = [{ id: 'potk_1', status: 'active' }];
    expect(await run('status')).toMatchObject({ status, verified: false });
    expect(worker).toMatchObject({ whop_verification_status: status, identity_verification_status: 'unverified' });
  });
  it('keeps the saved method when Whop cannot say, and clears it only on a complete answer', async () => {
    identity = 'approved'; linked({ payout_method_saved_at: '2026-12-01T00:00:00Z' }); methods = new Error('timeout');
    expect(await run('status')).toMatchObject({ verified: true, method_saved: true, method_check: 'unavailable' });
    expect(worker.payout_method_saved_at).toBe('2026-12-01T00:00:00Z');
    methods = [{ id: 'potk_1', status: 'broken' }];
    expect(await run('status')).toMatchObject({ verified: false, method_saved: false });
    expect(worker.payout_method_saved_at).toBeNull();
  });
  it('restricts an approved worker without touching the account, approval or balance', async () => {
    identity = 'approved'; linked({ country: 'MZ', state: 'Gaza' }); methods = [{ id: 'potk_1', status: 'active' }];
    expect(await run('start')).toMatchObject({ eligibility: 'kyc_unavailable', status: 'approved', verified: false });
    expect(worker).toMatchObject({ whop_account_id: ACCOUNT, whop_live_account_confirmed: true, whop_verification_status: 'approved', wallet_balance: 25, payout_eligibility_status: 'kyc_unavailable' });
    expect(holds).toEqual([false]);
    expect(posts()).toEqual([]);
  });
  it('a failed check leaves the last good answer in place', async () => {
    await run('status');
    const good = countries.get('IN')!;
    countries.set('IN', { ...good, expires_at: '2020-01-01T00:00:00Z' });
    supported = new Error('500');
    expect(await run('status')).toMatchObject({ eligibility: 'eligible' });
    expect(countries.get('IN')).toMatchObject({ has_any: true, answered_at: good.answered_at, last_outcome: 'unavailable' });
  });
  it('reuses a fresh answer', async () => { await run('status'); const asked = calls.filter(c => c.path.includes('supported')).length; await run('status', true); expect(calls.filter(c => c.path.includes('supported')).length).toBe(asked); });
});

it('the hourly upkeep renews old answers with read-only calls', async () => {
  await run('status'); countries.set('IN', { ...countries.get('IN')!, expires_at: '2020-01-01T00:00:00Z' }); calls = [];
  expect(await refreshStaleCountries(store, path => whop(path), COMPANY)).toBe(1);
  expect(Date.parse(countries.get('IN')!.expires_at!)).toBeGreaterThan(Date.now());
  expect(posts()).toEqual([]);
});
