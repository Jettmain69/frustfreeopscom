import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { classifyProviderError, handlePayoutEvent, payoutStore, reconcileWithdrawal, sendWithdrawal, cents, type EventDeps, type Payout, type PayoutProvider, type PayoutStore, type Transfer, type Withdrawal } from '../../supabase/functions/_shared/payout-flow';

// The real database rules (migrations 0136–0137) run in an in-memory Postgres; Whop is always a mock. No real money moves.
const finance = randomUUID(), support = randomUUID(), owner = randomUUID();
const ACCOUNT = 'biz_worker';
let db: PGlite;
const asUser = async (id: string) => { await db.exec('RESET ROLE'); await db.query("SELECT set_config('app.uid',$1,false)", [id]); await db.exec('SET ROLE authenticated'); };
const asService = () => db.exec('RESET ROLE');
const iso = (row: Record<string, unknown>) => ({ ...row, requested_at: new Date(row.requested_at as string).toISOString() }) as unknown as Withdrawal;

beforeAll(async () => {
  db = new PGlite();
  await db.exec(`CREATE ROLE authenticated; CREATE ROLE anon; CREATE ROLE service_role BYPASSRLS; CREATE SCHEMA auth;
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT nullif(current_setting('app.uid',true),'')::uuid $$;
    GRANT USAGE ON SCHEMA auth, public TO authenticated, service_role;
    CREATE TYPE public.team_role AS ENUM ('super_admin','support','verifier','moderator','finance');
    CREATE TABLE public.profiles(user_id uuid PRIMARY KEY,name text,email text,wallet_balance numeric NOT NULL DEFAULT 0 CONSTRAINT wallet_balance_nonnegative CHECK (wallet_balance>=0),payout_preference text NOT NULL DEFAULT 'weekly');
    CREATE TABLE public.user_roles(user_id uuid,role text);
    CREATE TABLE public.user_team_roles(user_id uuid PRIMARY KEY,team_role public.team_role NOT NULL);
    CREATE TABLE public.payout_requests(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),worker_id uuid NOT NULL REFERENCES public.profiles(user_id),amount numeric NOT NULL CHECK (amount>0),status text NOT NULL DEFAULT 'pending',
      requested_at timestamptz NOT NULL DEFAULT now(),payout_preference text NOT NULL,completed_at timestamptz,completed_by uuid,completed_by_email text,whop_transfer_id text,whop_payout_id text,failure_reason text,failed_at timestamptz,updated_at timestamptz NOT NULL DEFAULT now(),
      CONSTRAINT payout_requests_status_check CHECK (status IN ('pending','processing','completed','failed')));
    GRANT SELECT ON public.payout_requests TO authenticated;
    CREATE FUNCTION public.is_admin() RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER AS $$ SELECT EXISTS(SELECT 1 FROM public.user_team_roles WHERE user_id=auth.uid()) $$;
    CREATE FUNCTION public.worker_payout_verified(_user_id uuid) RETURNS boolean LANGUAGE sql STABLE AS $$ SELECT true $$;
    CREATE FUNCTION public.preserve_audit_evidence() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'Permanent audit records cannot be changed or deleted'; END $$;
    INSERT INTO public.profiles(user_id,name) VALUES('${finance}','Finance'),('${support}','Support'),('${owner}','Owner');
    INSERT INTO public.user_team_roles VALUES('${finance}','finance'),('${support}','support'),('${owner}','super_admin');`);
  for (const name of ['0136_payout_reconciliation.sql', '0137_payout_reconciliation_check_signature.sql']) await db.exec(readFileSync(new URL(`../../drizzle/migrations/${name}`, import.meta.url), 'utf8'));
}, 30000);
afterAll(async () => { await db?.close(); });

// ---- helpers ---------------------------------------------------------------------------------------------------
const newWorker = async (balance = 100) => {
  const id = randomUUID();
  await asService();
  await db.query('INSERT INTO public.profiles(user_id,name,wallet_balance) VALUES($1,$2,$3)', [id, 'Worker', balance]);
  await db.query(`INSERT INTO public.user_roles VALUES($1,'worker')`, [id]);
  return id;
};
const request = async (worker: string, amount = 40) => { await asUser(worker); try { return iso((await db.query<Record<string, unknown>>('SELECT * FROM public.request_withdrawal($1)', [amount])).rows[0]); } finally { await asService(); } };
const row = async (id: string) => { await asService(); return (await db.query<Record<string, string | boolean | null>>('SELECT * FROM public.payout_requests WHERE id=$1', [id])).rows[0]; };
const balance = async (worker: string) => Number((await db.query<{ wallet_balance: string }>('SELECT wallet_balance FROM public.profiles WHERE user_id=$1', [worker])).rows[0].wallet_balance);
const restores = async (id: string) => (await db.query('SELECT 1 FROM public.payout_ledger WHERE payout_request_id=$1 AND wallet_delta>0', [id])).rows.length;
/** The store the functions use, pointed at the test database. `failing` makes the next n writes fail like a database outage. */
const store = (failing = { n: 0 }): PayoutStore => payoutStore(async (fn, a) => {
  if (failing.n > 0) { failing.n--; return { data: null, error: { message: 'connection lost' } }; }
  await asService();
  try {
    const r = fn === 'payout_apply_internal'
      ? await db.query<Record<string, unknown>>('SELECT * FROM public.payout_apply_internal($1,$2,$3::jsonb,$4)', [a._id, a._to, JSON.stringify(a._refs ?? {}), a._reason ?? null])
      : await db.query<Record<string, unknown>>('SELECT * FROM public.payout_flag_internal($1,$2,$3)', [a._id, a._reason, a._provider_status ?? null]);
    return { data: iso(r.rows[0]), error: null };
  } catch (e) { return { data: null, error: { message: (e as Error).message } }; }
});
const http = (status: number, message: string) => Object.assign(new Error(message), { status });
const timeout = () => new TypeError('network timeout');
/** A mock Whop. Records what it was asked to create so tests can prove nothing was sent twice. */
function whop(over: Partial<PayoutProvider> = {}) {
  const transfers = new Map<string, Transfer>(), payouts = new Map<string, Payout>();
  const calls = { createTransfer: 0, createPayout: 0, recover: 0, findTransfer: 0 };
  const base: PayoutProvider = {
    createTransfer: async w => { calls.createTransfer++; const t: Transfer = transfers.get(w.id) ?? { id: `ctf_${w.id.slice(0, 8)}`, status: 'succeeded', amount: cents(w.amount), metadata: { payout_request_id: w.id } }; transfers.set(w.id, t); return t; },
    findTransfer: async w => { calls.findTransfer++; return transfers.get(w.id) ?? null; },
    getTransfer: async id => { const t = [...transfers.values()].find(x => x.id === id); if (!t) throw http(404, 'not found'); return t; },
    createPayout: async w => { calls.createPayout++; const p: Payout = payouts.get(w.id) ?? { id: `wdrl_${w.id.slice(0, 8)}`, status: 'processing', amount: cents(w.amount), fundsReturned: false, metadata: { payout_request_id: w.id } }; payouts.set(w.id, p); return p; },
    findPayout: async w => payouts.get(w.id) ?? null,
    getPayout: async id => { const p = [...payouts.values()].find(x => x.id === id); if (!p) throw http(404, 'not found'); return p; },
    recover: async w => { calls.recover++; const t: Transfer = { id: `ctf_back_${w.id.slice(0, 8)}`, status: 'succeeded', amount: cents(w.amount), metadata: { payout_return_id: w.id } }; transfers.set(`back:${w.id}`, t); return t; },
  };
  return { provider: { ...base, ...over } as PayoutProvider, calls, transfers, payouts, base };
}
const deps = (w: ReturnType<typeof whop>, s: PayoutStore = store()): EventDeps => ({
  provider: w.provider, store: s, accountFor: async () => ACCOUNT,
  find: async by => { await asService(); const r = by.id ? await db.query<Record<string, unknown>>('SELECT * FROM public.payout_requests WHERE id=$1', [by.id]) : by.payoutId ? await db.query<Record<string, unknown>>('SELECT * FROM public.payout_requests WHERE whop_payout_id=$1', [by.payoutId]) : await db.query<Record<string, unknown>>('SELECT * FROM public.payout_requests WHERE whop_transfer_id=$1 OR recovery_transfer_id=$1', [by.transferId]); return r.rows[0] ? iso(r.rows[0]) : null; },
});
const payoutEvent = (w: Withdrawal, m: ReturnType<typeof whop>, type: string, status?: string) => handlePayoutEvent(type, { id: `wdrl_${w.id.slice(0, 8)}`, status, amount: String(w.amount), metadata: { payout_request_id: w.id } }, deps(m));
/** A withdrawal already sent to the bank ('processing'), optionally settled as paid. */
const sent = async (paid = false, amount = 40) => {
  const worker = await newWorker(); const w = await request(worker, amount); const m = whop();
  expect((await sendWithdrawal(w, ACCOUNT, 'potk_1', m.provider, store())).body.status).toBe('processing');
  if (paid) { await payoutEvent(w, m, 'payout.updated', 'completed'); expect((await row(w.id)).status).toBe('completed'); }
  return { worker, w, m };
};
const failPayout = (m: ReturnType<typeof whop>, w: Withdrawal, status: string, fundsReturned = true) => m.payouts.set(w.id, { ...m.payouts.get(w.id)!, status, fundsReturned });

// ---- withdrawals -----------------------------------------------------------------------------------------------
describe('starting a withdrawal', () => {
  it('reserves the amount, sends it once and completes when Whop reports the bank payout paid', async () => {
    const { worker, w } = await sent(true);
    expect(await balance(worker)).toBe(60);
    const r = await row(w.id);
    expect([r.status, r.whop_transfer_id, r.whop_payout_id, r.wallet_restored_at, r.reconciliation_required]).toEqual(['completed', `ctf_${w.id.slice(0, 8)}`, `wdrl_${w.id.slice(0, 8)}`, null, false]);
    const ledger = (await db.query<{ entry_type: string; to_status: string; wallet_delta: string }>('SELECT entry_type,to_status,wallet_delta FROM public.payout_ledger WHERE payout_request_id=$1 ORDER BY created_at,id', [w.id])).rows;
    expect(ledger.map(l => [l.entry_type, l.to_status, Number(l.wallet_delta)])).toEqual([['reserve', 'pending', -40], ['transition', 'processing', 0], ['transition', 'completed', 0]]);
  });
  it('keeps the $10 minimum and refuses a second request while one is starting, or more than the balance', async () => {
    const worker = await newWorker();
    await expect(request(worker, 9.99)).rejects.toThrow('minimum withdrawal is $10.00');
    await request(worker, 40);
    await expect(request(worker, 40)).rejects.toThrow('already being started');
    expect(await balance(worker)).toBe(60);
    const other = await newWorker(30);
    await expect(request(other, 30.01)).rejects.toThrow('exceeds your available balance');
  });
  it('reserves only once when two requests are fired together', async () => {
    const worker = await newWorker(50);
    await asUser(worker);
    const results = await Promise.allSettled([db.query('SELECT public.request_withdrawal(40)'), db.query('SELECT public.request_withdrawal(40)')]);
    await asService();
    expect(results.filter(r => r.status === 'fulfilled')).toHaveLength(1);
    expect(await balance(worker)).toBe(10);
    // The in-memory database runs one statement at a time; on the live database the same guarantee comes from this row lock.
    const [fn] = (await db.query<{ d: string }>(`SELECT pg_get_functiondef('public.request_withdrawal(numeric)'::regprocedure) AS d`)).rows;
    expect(fn.d).toContain('FOR UPDATE');
  });
  it('returns the balance once when Whop definitely rejects the transfer, and asks Whop nothing more', async () => {
    const worker = await newWorker(); const w = await request(worker);
    const m = whop({ createTransfer: async () => { throw http(400, 'Insufficient balance'); } });
    const res = await sendWithdrawal(w, ACCOUNT, 'potk_1', m.provider, store());
    expect(res.http).toBe(502); expect(String(res.body.error)).toContain('your balance was returned');
    expect([(await row(w.id)).status, await balance(worker), await restores(w.id)]).toEqual(['failed', 100, 1]);
    expect([m.calls.findTransfer, m.calls.createPayout]).toEqual([0, 0]);
  });
  it('continues with the transfer Whop already made when the answer timed out, without sending a second one', async () => {
    const worker = await newWorker(); const w = await request(worker);
    const m = whop(); const real = m.provider.createTransfer;
    m.provider.createTransfer = async (x, a) => { await real(x, a); throw timeout(); };
    const res = await sendWithdrawal(w, ACCOUNT, 'potk_1', m.provider, store());
    expect(res.body.status).toBe('processing');
    expect([m.calls.createTransfer, m.calls.findTransfer, m.transfers.size]).toEqual([1, 1, 1]);
    expect([(await row(w.id)).whop_transfer_id, await balance(worker)]).toEqual([`ctf_${w.id.slice(0, 8)}`, 60]);
  });
  it.each([['a timeout', timeout()], ['a dropped connection', new TypeError('connection reset')], ['a server error', http(503, 'unavailable')], ['an idempotency conflict', http(409, 'in progress')]])('keeps the amount reserved for review after %s with no transfer found, and never credits the wallet', async (_name, error) => {
    const worker = await newWorker(); const w = await request(worker);
    const m = whop({ createTransfer: async () => { m.calls.createTransfer++; throw error; } });
    const res = await sendWithdrawal(w, ACCOUNT, 'potk_1', m.provider, store());
    expect([res.http, res.body.status]).toEqual([202, 'review']);
    const r = await row(w.id);
    expect([r.status, r.reconciliation_required, r.provider_status, r.wallet_restored_at]).toEqual(['manual_review', true, 'transfer:not_found', null]);
    expect([await balance(worker), await restores(w.id), m.calls.createTransfer, m.calls.createPayout]).toEqual([60, 0, 1, 0]);
  });
  it('treats an unreadable Whop answer as unknown, and a refusal as definite', () => {
    expect(classifyProviderError(new SyntaxError('bad json')).outcome).toBe('uncertain');
    expect(classifyProviderError(http(500, 'x')).outcome).toBe('uncertain');
    for (const s of [400, 401, 403, 404, 422, 429]) expect(classifyProviderError(http(s, 'x')).outcome).toBe('rejected');
  });
  it('does not report success when the database fails after Whop sent the money, keeps the references, and heals from the next Whop event', async () => {
    const worker = await newWorker(); const w = await request(worker); const m = whop(); const logs: string[] = [];
    const res = await sendWithdrawal(w, ACCOUNT, 'potk_1', m.provider, store({ n: 5 }), l => logs.push(l));
    expect(res.http).toBe(500); expect(String(res.body.error)).toContain('could not record it'); expect(res.body.reference).toBe(w.id);
    expect(logs.join(' ')).toContain(`transfer ctf_${w.id.slice(0, 8)} payout wdrl_${w.id.slice(0, 8)}`);
    expect([(await row(w.id)).status, await balance(worker), await restores(w.id)]).toEqual(['pending', 60, 0]);
    await payoutEvent(w, m, 'payout.created', 'processing');
    expect([(await row(w.id)).status, (await row(w.id)).whop_payout_id]).toEqual(['processing', `wdrl_${w.id.slice(0, 8)}`]);
    await payoutEvent(w, m, 'payout.updated', 'completed');
    expect([(await row(w.id)).status, await balance(worker)]).toEqual(['completed', 60]);
  });
  it('flags a withdrawal whose bank payout could not start: the money is in the worker\'s Whop balance, not the wallet', async () => {
    const worker = await newWorker(); const w = await request(worker);
    const m = whop({ createPayout: async () => { throw http(422, 'Payout method needs attention'); } });
    const res = await sendWithdrawal(w, ACCOUNT, 'potk_1', m.provider, store());
    expect(res.body.status).toBe('processing'); expect(res.body.warning).toBeTruthy();
    const r = await row(w.id);
    expect([r.status, r.reconciliation_required, r.whop_payout_id, await balance(worker)]).toEqual(['processing', true, null, 60]);
  });
});

// ---- Whop events -----------------------------------------------------------------------------------------------
describe('failed and reversed bank payouts', () => {
  it('recovers a failed bank payout to the platform, records the recovery and returns the wallet once', async () => {
    const { worker, w, m } = await sent(); failPayout(m, w, 'failed');
    expect((await payoutEvent(w, m, 'payout.updated', 'failed')).http).toBe(200);
    const r = await row(w.id);
    expect([r.status, r.recovery_transfer_id, r.reconciliation_required, await balance(worker), await restores(w.id), m.calls.recover]).toEqual(['recovered', `ctf_back_${w.id.slice(0, 8)}`, false, 100, 1, 1]);
  });
  it('sends an unsuccessful recovery to finance review without touching the wallet', async () => {
    const { worker, w, m } = await sent(); failPayout(m, w, 'failed');
    m.provider.recover = async () => { throw http(400, 'Insufficient balance'); };
    await payoutEvent(w, m, 'payout.updated', 'failed');
    const r = await row(w.id);
    expect([r.status, r.reconciliation_required, await balance(worker), await restores(w.id)]).toEqual(['manual_review', true, 60, 0]);
    expect(String(r.reconciliation_reason)).toContain('refused the recovery');
    // A later repeat of the failure does not retry or restore anything behind finance's back.
    expect((await payoutEvent(w, m, 'payout.updated', 'failed')).body.ignored).toBe(true);
    expect(await balance(worker)).toBe(60);
  });
  it('keeps waiting when the recovery outcome is unknown, then recovers once on redelivery', async () => {
    const { worker, w, m } = await sent(); failPayout(m, w, 'failed'); const real = m.provider.recover;
    m.provider.recover = async () => { throw timeout(); };
    expect((await payoutEvent(w, m, 'payout.updated', 'failed')).http).toBe(503);
    expect([(await row(w.id)).status, await balance(worker)]).toEqual(['reversal_pending', 60]);
    m.provider.recover = real;
    await payoutEvent(w, m, 'payout.updated', 'failed');
    expect([(await row(w.id)).status, await balance(worker), await restores(w.id)]).toEqual(['recovered', 100, 1]);
  });
  it('processes a reversal that arrives after the withdrawal was completed', async () => {
    const { worker, w, m } = await sent(true); failPayout(m, w, 'reversed');
    await payoutEvent(w, m, 'payout.reversed');
    const r = await row(w.id);
    expect([r.status, r.provider_status, r.reversed_at !== null, await balance(worker), await restores(w.id)]).toEqual(['recovered', 'recovery:succeeded', true, 100, 1]);
  });
  it('does not return the wallet while Whop has not put the reversed funds back, or does not confirm the reversal at all', async () => {
    const a = await sent(true); failPayout(a.m, a.w, 'reversed', false);
    await payoutEvent(a.w, a.m, 'payout.reversed');
    expect([(await row(a.w.id)).status, await balance(a.worker), a.m.calls.recover]).toEqual(['reversal_pending', 60, 0]);
    const b = await sent(true); // Whop still shows the payout as completed
    await payoutEvent(b.w, b.m, 'payout.reversed');
    expect([(await row(b.w.id)).status, await balance(b.worker), b.m.calls.recover]).toEqual(['manual_review', 60, 0]);
  });
  it('ignores duplicate reversal events: one recovery, one wallet return', async () => {
    const { worker, w, m } = await sent(true); failPayout(m, w, 'reversed');
    for (let i = 0; i < 3; i++) await payoutEvent(w, m, 'payout.reversed');
    await payoutEvent(w, m, 'payout.updated', 'reversed');
    expect([(await row(w.id)).status, await balance(worker), await restores(w.id), m.calls.recover]).toEqual(['recovered', 100, 1, 1]);
  });
  it('ignores duplicate and out-of-order events', async () => {
    const { worker, w, m } = await sent(true);
    await payoutEvent(w, m, 'payout.updated', 'completed'); // duplicate completion
    await payoutEvent(w, m, 'payout.updated', 'processing'); // late "processing"
    await payoutEvent(w, m, 'payout.created', 'requested');
    expect((await row(w.id)).status).toBe('completed');
    failPayout(m, w, 'reversed'); await payoutEvent(w, m, 'payout.reversed');
    await payoutEvent(w, m, 'payout.updated', 'completed'); // completion delivered after the reversal
    await payoutEvent(w, m, 'payout.updated', 'processing');
    expect([(await row(w.id)).status, await balance(worker), await restores(w.id)]).toEqual(['recovered', 100, 1]);
    // "Paid" delivered before the withdraw function recorded anything.
    const worker2 = await newWorker(); const w2 = await request(worker2); const m2 = whop(); await m2.base.createPayout(w2, ACCOUNT, 'potk_1');
    await payoutEvent(w2, m2, 'payout.updated', 'completed');
    expect([(await row(w2.id)).status, await balance(worker2)]).toEqual(['completed', 60]);
  });
  it('survives an interrupted delivery: a database failure mid-recovery is retried without a second wallet return', async () => {
    const { worker, w, m } = await sent(true); failPayout(m, w, 'reversed');
    const flaky = { n: 0 }; const s = store(flaky); const inner = s.apply;
    s.apply = async (id, to, refs, reason) => { if (to === 'recovered') flaky.n = 1; return inner(id, to, refs, reason); };
    await expect(handlePayoutEvent('payout.reversed', { id: `wdrl_${w.id.slice(0, 8)}`, metadata: { payout_request_id: w.id } }, deps(m, s))).rejects.toThrow('connection lost');
    expect([(await row(w.id)).status, await balance(worker)]).toEqual(['reversal_pending', 60]);
    await payoutEvent(w, m, 'payout.reversed'); // Whop delivers again
    expect([(await row(w.id)).status, await balance(worker), await restores(w.id)]).toEqual(['recovered', 100, 1]);
  });
  it('validates each event against the withdrawal: another payout is refused and a different amount is flagged, not acted on', async () => {
    const { worker, w, m } = await sent();
    expect((await handlePayoutEvent('payout.updated', { id: 'wdrl_someone_else', status: 'failed', metadata: { payout_request_id: w.id } }, deps(m))).http).toBe(400);
    const res = await handlePayoutEvent('payout.updated', { id: `wdrl_${w.id.slice(0, 8)}`, status: 'failed', amount: '4000.00', metadata: { payout_request_id: w.id } }, deps(m));
    expect(res.body.flagged).toBe(true);
    expect([(await row(w.id)).status, (await row(w.id)).reconciliation_required, await balance(worker)]).toEqual(['processing', true, 60]);
    expect((await handlePayoutEvent('payout.updated', { id: 'wdrl_unknown', status: 'failed' }, deps(m))).body.ignored).toBe(true);
  });
  it('returns the balance for a failed transfer only when Whop confirms it, and flags a transfer that completes afterwards', async () => {
    const worker = await newWorker(); const w = await request(worker);
    const m = whop({ createTransfer: async () => { throw timeout(); } });
    await sendWithdrawal(w, ACCOUNT, 'potk_1', m.provider, store());
    m.transfers.set(w.id, { id: 'ctf_late', status: 'processing', amount: null, metadata: {} });
    const ev = { id: 'ctf_late', metadata: { payout_request_id: w.id } };
    expect((await handlePayoutEvent('transfer.failed', ev, deps(m))).body.ignored).toBe(true); // Whop does not confirm it failed
    expect(await balance(worker)).toBe(60);
    m.transfers.set(w.id, { id: 'ctf_late', status: 'failed', amount: null, metadata: {} });
    await handlePayoutEvent('transfer.failed', ev, deps(m));
    await handlePayoutEvent('transfer.failed', ev, deps(m));
    expect([(await row(w.id)).status, await balance(worker), await restores(w.id)]).toEqual(['failed', 100, 1]);
    expect((await handlePayoutEvent('transfer.completed', ev, deps(m))).body.flagged).toBe(true);
    const r = await row(w.id);
    expect([r.status, r.reconciliation_required, await balance(worker)]).toEqual(['failed', true, 100]);
  });
});

// ---- database safeguards -----------------------------------------------------------------------------------------
describe('database safeguards', () => {
  it('never restores a wallet twice, whichever path asks', async () => {
    const worker = await newWorker(); const w = await request(worker);
    await db.query('SELECT public.payout_finish_internal($1,false,$2)', [w.id, 'first']);
    await db.query('SELECT public.payout_finish_internal($1,false,$2)', [w.id, 'again']);
    await db.query(`SELECT public.payout_apply_internal($1,'recovered','{"recovery_id":"ctf_x"}'::jsonb,'again')`, [w.id]);
    expect([(await row(w.id)).status, await balance(worker), await restores(w.id)]).toEqual(['failed', 100, 1]);
    await expect(db.query('UPDATE public.payout_requests SET wallet_restored_at=now() WHERE id=$1', [w.id])).rejects.toThrow('already returned');
    await expect(db.query(`INSERT INTO public.payout_ledger(payout_request_id,worker_id,entry_type,to_status,amount,wallet_delta) VALUES($1,$2,'wallet_restore','failed',40,40)`, [w.id, worker])).rejects.toThrow(/unique|duplicate/i);
  });
  it('does not release a withdrawal as "failed" once a bank payout exists', async () => {
    const { worker, w } = await sent();
    await db.query('SELECT public.payout_finish_internal($1,false,$2)', [w.id, 'transfer failed']);
    expect([(await row(w.id)).status, await balance(worker)]).toEqual(['processing', 60]);
  });
  it('refuses status changes outside the permitted list, and keeps the ledger permanent', async () => {
    const { w } = await sent(true);
    for (const to of ['pending', 'processing', 'failed', 'recovered', 'manual_review']) await expect(db.query('UPDATE public.payout_requests SET status=$2 WHERE id=$1', [w.id, to])).rejects.toThrow('cannot move from completed');
    await expect(db.query('UPDATE public.payout_requests SET amount=1 WHERE id=$1', [w.id])).rejects.toThrow('cannot change');
    await expect(db.query('DELETE FROM public.payout_ledger WHERE payout_request_id=$1', [w.id])).rejects.toThrow('Permanent audit records');
    await expect(db.query(`UPDATE public.payout_ledger SET reason='x' WHERE payout_request_id=$1`, [w.id])).rejects.toThrow('Permanent audit records');
    const allowed = (await db.query<{ f: string; t: string }>(`SELECT f,t FROM unnest(ARRAY['pending','processing','completed','failed','reversal_pending','recovered','manual_review']) f, unnest(ARRAY['pending','processing','completed','failed','reversal_pending','recovered','manual_review']) t WHERE public.payout_transition_allowed(f,t) ORDER BY 1,2`)).rows.map(r => `${r.f}>${r.t}`);
    expect(allowed).toEqual(['completed>reversal_pending', 'manual_review>completed', 'manual_review>failed', 'manual_review>processing', 'manual_review>recovered', 'manual_review>reversal_pending', 'pending>failed', 'pending>manual_review', 'pending>processing', 'processing>completed', 'processing>failed', 'processing>manual_review', 'processing>reversal_pending', 'reversal_pending>manual_review', 'reversal_pending>recovered']);
  });
  it('keeps settlement functions and the ledger away from signed-in members', async () => {
    const { worker, w } = await sent();
    await asUser(worker);
    await expect(db.query(`SELECT public.payout_apply_internal($1,'failed')`, [w.id])).rejects.toThrow('permission denied');
    await expect(db.query(`SELECT public.payout_flag_internal($1,'x')`, [w.id])).rejects.toThrow('permission denied');
    expect((await db.query('SELECT 1 FROM public.payout_ledger')).rows).toHaveLength(0);
    await asService();
  });
});

// ---- finance reconciliation --------------------------------------------------------------------------------------
describe('finance reconciliation', () => {
  const stuck = async () => { const x = await sent(); failPayout(x.m, x.w, 'failed'); x.m.provider.recover = async () => { throw http(400, 'Insufficient balance'); }; await payoutEvent(x.w, x.m, 'payout.updated', 'failed'); return x; };
  const act = async (who: string, id: string, action: string, reason: string) => { await asUser(who); try { return (await db.query<{ status: string }>('SELECT * FROM public.admin_reconcile_payout($1,$2,$3)', [id, action, reason])).rows[0]; } finally { await asService(); } };
  it('is closed to ordinary staff and members, and open to Finance staff and super-admins', async () => {
    const { worker, w } = await stuck();
    for (const who of [support, worker]) {
      await asUser(who);
      await expect(db.query('SELECT public.admin_payout_reconciliation(0,true)')).rejects.toThrow('Financial administrators only');
      await expect(db.query(`SELECT public.admin_reconcile_payout($1,'restore_wallet','Recovered on Whop by hand')`, [w.id])).rejects.toThrow('Financial administrators only');
      expect((await db.query('SELECT 1 FROM public.payout_ledger')).rows).toHaveLength(0);
    }
    for (const who of [finance, owner]) {
      await asUser(who);
      const list = (await db.query<{ r: { open: number; requests: { id: string; reservation_status: string; needs_reconciliation: boolean; history: unknown[] }[] } }>('SELECT public.admin_payout_reconciliation(0,true) AS r')).rows[0].r;
      const mine = list.requests.find(x => x.id === w.id)!;
      expect([mine.reservation_status, mine.needs_reconciliation, mine.history.length > 2, list.open > 0]).toEqual(['reserved', true, true, true]);
    }
    await asService();
  });
  it('requires a reason, returns the wallet exactly once and records who decided and why', async () => {
    const { worker, w } = await stuck();
    await expect(act(finance, w.id, 'restore_wallet', 'short')).rejects.toThrow('reason of 10 to 1000');
    await expect(act(finance, w.id, 'delete', 'A perfectly good reason')).rejects.toThrow('Unknown action');
    expect((await act(finance, w.id, 'restore_wallet', 'Pulled back on Whop by hand, ref ctf_manual')).status).toBe('recovered');
    expect([await balance(worker), await restores(w.id)]).toEqual([100, 1]);
    await expect(act(finance, w.id, 'restore_wallet', 'Trying to return it a second time')).rejects.toThrow('does not need reconciliation');
    const entry = (await db.query<{ entry_type: string; actor_id: string; reason: string; wallet_delta: string }>(`SELECT * FROM public.payout_ledger WHERE payout_request_id=$1 AND wallet_delta>0`, [w.id])).rows[0];
    expect([entry.entry_type, entry.actor_id, entry.reason, Number(entry.wallet_delta)]).toEqual(['manual_adjustment', finance, 'Pulled back on Whop by hand, ref ctf_manual', 40]);
    const r = await row(w.id);
    expect([r.resolved_by, r.resolution_note, r.reconciliation_required]).toEqual([finance, 'Pulled back on Whop by hand, ref ctf_manual', false]);
  });
  it('can confirm the worker kept the money instead, which never credits the wallet', async () => {
    const { worker, w } = await stuck();
    expect((await act(owner, w.id, 'confirm_paid', 'Worker withdrew it from their Whop balance')).status).toBe('completed');
    expect([await balance(worker), await restores(w.id)]).toEqual([60, 0]);
    await expect(act(owner, w.id, 'restore_wallet', 'Changing my mind afterwards')).rejects.toThrow('does not need reconciliation');
  });
  it('flags a payout that Whop completes after finance returned the wallet, without moving any balance', async () => {
    const { worker, w, m } = await stuck();
    await act(finance, w.id, 'restore_wallet', 'Recovered on Whop by hand, ref ctf_manual');
    const res = await payoutEvent(w, m, 'payout.updated', 'completed');
    expect(res.body.flagged).toBe(true);
    const r = await row(w.id);
    expect([r.status, r.reconciliation_required, r.provider_status, await balance(worker), await restores(w.id)]).toEqual(['recovered', true, 'payout:completed', 100, 1]);
  });
  it('lets a flagged but settled withdrawal be marked reviewed only, with no money moved', async () => {
    const { worker, w, m } = await sent(true);
    await handlePayoutEvent('payout.updated', { id: `wdrl_${w.id.slice(0, 8)}`, status: 'completed', amount: '1.00', metadata: { payout_request_id: w.id } }, deps(m));
    await expect(act(finance, w.id, 'restore_wallet', 'Should never be possible here')).rejects.toThrow('already settled');
    await act(finance, w.id, 'mark_reviewed', 'Checked on Whop: amount is correct');
    expect([(await row(w.id)).status, (await row(w.id)).reconciliation_required, await balance(worker)]).toEqual(['completed', false, 60]);
  });
  it('"Check with Whop" settles only what Whop confirms and never sends money again', async () => {
    // Unknown transfer outcome, Whop has no transfer: stays reserved for a finance decision.
    const worker = await newWorker(); const w = await request(worker);
    const m = whop({ createTransfer: async () => { throw timeout(); } });
    await sendWithdrawal(w, ACCOUNT, 'potk_1', m.provider, store());
    const held = iso(await row(w.id) as Record<string, unknown>);
    expect(await reconcileWithdrawal(held, ACCOUNT, m.provider, store())).toContain('no transfer');
    expect([(await row(w.id)).status, await balance(worker), m.calls.createTransfer, m.calls.createPayout]).toEqual(['manual_review', 60, 0, 0]);
    // Whop confirms the transfer failed: released once.
    m.transfers.set(w.id, { id: 'ctf_f', status: 'failed', amount: null, metadata: {} });
    expect(await reconcileWithdrawal(held, ACCOUNT, m.provider, store())).toContain('returned to the wallet');
    expect([(await row(w.id)).status, await balance(worker), await restores(w.id)]).toEqual(['failed', 100, 1]);
    // Whop confirms the transfer went through but no payout exists: money is in the worker's Whop balance, wallet untouched.
    const worker2 = await newWorker(); const w2 = await request(worker2);
    const m2 = whop({ createTransfer: async () => { throw timeout(); } });
    await sendWithdrawal(w2, ACCOUNT, 'potk_1', m2.provider, store());
    m2.transfers.set(w2.id, { id: 'ctf_ok', status: 'succeeded', amount: 4000, metadata: {} });
    expect(await reconcileWithdrawal(iso(await row(w2.id) as Record<string, unknown>), ACCOUNT, m2.provider, store())).toContain("professional's Whop balance");
    const r2 = await row(w2.id);
    expect([r2.status, r2.whop_transfer_id, r2.reconciliation_required, await balance(worker2)]).toEqual(['processing', 'ctf_ok', true, 60]);
  });
});
