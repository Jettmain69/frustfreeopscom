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
  verified: async () => !worker.deleted && worker.identity_verification_status === 'verified' && Boolean(worker.payout_method_status),
  worker: async () => ({ ...worker }),
  saveWorker: async (_id, fields, version) => { if (worker.version !== version) return false; Object.assign(worker, fields); return true; },
  country: async code => countries.get(code) ?? null,
  saveCountry: async row => { countries.set(row.country, { methods: null, has_any: null, has_bank: null, answered_at: null, expires_at: null, ...countries.get(row.country), ...row }); },
  staleCountries: async limit => [...countries.values()].filter(c => c.expires_at && Date.parse(c.expires_at) < Date.now()).map(c => c.country).slice(0, limit),
  check: async (_, account, op, version, fields = {}) => {
    if (worker.whop_account_id !== account || worker.deleted) return null;
    if (op === 'begin') { worker.payout_account_state = 'checking'; return worker.version = Number(worker.version ?? 0) + 1; }
    if (version !== worker.version) return null;
    if (op === 'empty') worker.payout_account_state = 'unknown';
    if (op === 'adopt') Object.assign(worker, { whop_account_id: fields.id, whop_account_environment: fields.mode });
    if (op === 'finish') {
      holds.push(!fields.enabled || fields.identity !== 'approved');
      Object.assign(worker, { whop_live_account_confirmed: true, whop_verification_status: fields.identity,
        identity_verification_status: fields.identity === 'approved' ? 'verified' : 'unverified',
        payout_method_status: fields.method, payout_method_saved_at: fields.method ? new Date().toISOString() : null });
    }
    return version ?? null;
  },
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
  it('ends the check for a worker who only has an old test account, creating nothing until they start', async () => {
    Object.assign(worker, { whop_account_id: 'biz_OldTest', whop_account_environment: 'sandbox', whop_verification_status: 'approved' });
    expect(await run('status')).toMatchObject({ status: 'not_started', verified: false });
    expect(worker.payout_account_state).toBe('unknown');
    expect(posts()).toEqual([]);
    expect(await run('start')).toMatchObject({ status: 'not_started', url: 'https://whop.example/onboarding' });
    expect(worker).toMatchObject({ whop_account_id: ACCOUNT, whop_account_environment: 'live' });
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
  it('invalidates evidence on a timeout and on a broken destination', async () => {
    identity = 'approved'; linked({ payout_method_saved_at: '2026-12-01T00:00:00Z' }); methods = new Error('timeout');
    expect(await run('status')).toMatchObject({ verified: false, method_saved: false, method_check: 'unavailable' });
    expect(worker.payout_method_saved_at).toBeNull();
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

describe('Authoritative provider evidence', () => {
  const refresh = (read: typeof whop) => runPayoutOnboarding({ store, whop: read, companyId: COMPANY, mode: 'live',
    userId: USER, email: 'worker@example.test', action: 'status', origin: 'https://site.example' });
  beforeEach(() => {
    identity = 'approved'; linked(); methods = [{ id: 'potk_1', status: 'active' }];
  });
  it.each([{ payouts_enabled: false }, { payouts_enabled: undefined }, { status: 'suspended' }, { status: 'disabled' }])('refuses %j', async change => {
    const result = await refresh(async path => path.startsWith('/accounts/') ? { ...await whop(path), ...change } : whop(path));
    expect(result.body).toMatchObject({ verified: false, method_saved: true });
    expect(holds).toEqual([true]);
    expect(worker).toMatchObject({ wallet_balance: 25, whop_live_account_confirmed: true });
  });
  it('does not finish a request overtaken by deletion or auto-recover on start', async () => {
    const result = await refresh(async path => {
      if (path.startsWith('/payouts/methods')) Object.assign(worker, { deleted: true, whop_live_account_confirmed: false });
      return whop(path);
    });
    expect(result.http).toBe(409);
    expect(worker.whop_live_account_confirmed).toBe(false);
    expect(await run('start')).toHaveProperty('error');
    expect(posts()).toEqual([]);
    expect(holds).toEqual([]);
  });
  it('a newer check wins even when the old account lookup completes last', async () => {
    const first = await refresh(async path => {
      if (path.startsWith('/accounts/')) {
        const next = await refresh(async p => p.startsWith('/accounts/') ? { ...await whop(p), payouts_enabled: false } : whop(p));
        expect(next.body.verified).toBe(false);
      }
      return whop(path);
    });
    expect(first.http).toBe(409);
    expect(holds).toEqual([true]);
  });
  it('invalidates a previous success on an HTTP error and then a broken method', async () => {
    expect((await run('status')).verified).toBe(true);
    methods = new Error('HTTP 503');
    expect((await run('status')).verified).toBe(false);
    methods = [{ id: 'potk_1', status: 'broken' }];
    expect((await run('status')).verified).toBe(false);
  });
});

it('joins a completed leader across sessions without reading Whop again', async () => {
  identity = 'approved'; linked(); methods = [{ id: 'potk_1', status: 'active' }];
  expect((await run('status')).verified).toBe(true);
  calls = [];
  const follower = { ...store, check: async () => -1 };
  const result = await runPayoutOnboarding({ store: follower, whop, companyId: COMPANY, mode: 'live', userId: USER, email: '', action: 'status', origin: '' });
  expect(result.body.verified).toBe(true);
  expect(calls).toEqual([]);
});
it('does not advertise an otherwise approved worker when the database denies clearance', async () => {
  identity = 'approved'; linked(); methods = [{ id: 'potk_1', status: 'active' }];
  const result = await runPayoutOnboarding({ store: { ...store, verified: async () => false }, whop, companyId: COMPANY, mode: 'live', userId: USER, email: '', action: 'start', origin: '' });
  expect(result.body).toMatchObject({ verified: false, method_saved: true });
  expect(posts()).toEqual([]);
});

it('returns temporary status without starting another provider request during a slow check', async () => {
  linked();
  const result = await runPayoutOnboarding({ store: { ...store, check: async () => -1, verified: async () => false },
    whop, companyId: COMPANY, mode: 'live', userId: USER, email: '', action: 'status', origin: '' });
  expect(result).toMatchObject({ http: 202, body: { pending: true, verified: false } });
  expect(calls).toEqual([]);
});
it.each([409, 429])('keeps the method unavailable after HTTP %i and reuses it after recovery', async code => {
  identity = 'approved'; linked(); methods = new Error('HTTP ' + code);
  expect(await run('start')).toMatchObject({ verified: false, method_check: 'unavailable' });
  methods = [{ id: 'potk_1', status: 'created' }];
  expect(await run('start')).toMatchObject({ verified: true, method_saved: true });
  expect(posts()).toEqual([]);
});

// Account management must never run the onboarding/withdrawal write path.
describe('Managing the worker’s own Whop account', () => {
  const manage = (read = whop) => runPayoutOnboarding({ store, whop: read, companyId: COMPANY, mode: 'live', userId: USER,
    email: 'worker@example.test', action: 'manage', origin: 'https://site.example' });
  it.each(['approved', 'pending'])('opens %s accounts without changing any stored data', async status => {
    identity = status; linked({ payout_method_status: 'active', identity_verification_status: 'verified' });
    const before = structuredClone(worker);
    expect((await manage()).body.url).toBe('https://whop.example/onboarding');
    expect(worker).toEqual(before);
    expect(countries.size).toBe(0);
    expect(holds).toEqual([]);
    expect(calls.map(c => c.path)).toEqual([`/accounts/${ACCOUNT}`, '/account_links']);
    expect(JSON.parse(posts()[0].body!)).toEqual({ account_id: ACCOUNT, refresh_url: 'https://site.example/payout-setup',
      return_url: 'https://site.example/payout-setup/complete', use_case: status === 'approved' ? 'payouts_portal' : 'account_onboarding' });
  });
  it.each([{}, { whop_account_id: 'biz_OldTest', whop_account_environment: 'sandbox' }])('redirects unlinked accounts to setup without creating anything', async fields => {
    Object.assign(worker, fields);
    const before = structuredClone(worker);
    expect((await manage()).body).toEqual({ needs_setup: true });
    expect(calls).toEqual([]); expect(worker).toEqual(before);
  });
  it.each([{ external_id: 'another-worker' }, { parent_account: { id: 'biz_OtherCompany' } }, { id: 'biz_OtherWorker' }])('refuses mismatched ownership %j', async fields => {
    linked();
    const result = await manage(async (path, init) => ({ ...await whop(path, init), ...fields }));
    expect(result.http).toBe(409); expect(posts()).toEqual([]);
  });
  it('does not reopen a deleted account', async () => {
    linked({ payout_account_state: 'deleted' });
    expect((await manage()).http).toBe(409); expect(calls).toEqual([]);
  });
  it('refuses a link if the account is deleted during the provider lookup', async () => {
    linked();
    expect((await manage(async (path, init) => {
      const response = await whop(path, init); worker.payout_account_state = 'deleted'; return response;
    })).http).toBe(409);
    expect(posts()).toEqual([]);
  });
  it('rejects an insecure provider link', async () => {
    linked();
    await expect(manage(async (path, init) => path === '/account_links' ? { url: 'http://whop.example' } : whop(path, init))).rejects.toThrow('account link');
  });
  it('can open an existing approved account without granting eligibility or touching a restricted balance', async () => {
    identity = 'approved'; linked({ country: 'MZ', payout_account_state: 'restricted' });
    const before = structuredClone(worker);
    expect((await manage()).body.url).toBeTruthy(); expect(worker).toEqual(before); expect(holds).toEqual([]);
  });
});
