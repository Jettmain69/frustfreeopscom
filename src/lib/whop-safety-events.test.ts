import { expect, it, vi } from 'vitest';
import { ACCOUNT_EVENTS, DISPUTE_EVENTS, handleWhopSafetyEvent, isSafetyEvent } from '../../supabase/functions/_shared/whop-safety-events';
function fixture(confirmed = true, attributed = true) {
  const updates: Record<string, unknown>[] = [], holds: Record<string, unknown>[] = [];
  const store = { rpc: vi.fn(async (_name: string, args: Record<string, unknown>) => { if (_name === 'worker_payout_verified') return { data: true, error: null };
    if (_name !== 'worker_payout_check') holds.push(args);
    if (args._operation === 'country') updates.push(args._fields as Record<string, unknown>);
    if (args._operation === 'event' || args._operation === 'delete') holds.push({ _active: true });
    if (args._operation === 'finish') {
      const fields = args._fields as Record<string, unknown>;
      holds.push({ _active: !fields.enabled || fields.identity !== 'approved' });
      updates.push({ whop_verification_status: fields.identity, identity_verification_status: fields.identity === 'approved' ? 'verified' : 'unverified',
        payout_method_saved_at: fields.method ? new Date().toISOString() : null });
    }
    return { data: 1, error: null }; }), from: (table: string) => {
    const q = { select: () => q, eq: () => q, update: (fields: Record<string, unknown>) => { updates.push(fields); return q; }, upsert: () => q, maybeSingle: async () => ({ data: table === 'profiles' && confirmed ? { user_id: 'worker', whop_account_id: 'biz_worker', whop_live_account_confirmed: true, whop_account_environment: 'live', country: 'IN', state: 'Goa' } : table === 'tasks' && attributed ? { id: 'task', locked_by: 'worker' } : null, error: null }), then: (resolve: (v: unknown) => unknown) => Promise.resolve({ data: [{ user_id: 'worker' }], error: null }).then(resolve) }; return q;
  } } as unknown as Parameters<typeof handleWhopSafetyEvent>[4];
  return { store, updates, holds };
}
const worker = { id: 'biz_worker', parent_account: { id: 'biz_platform' }, external_id: 'worker', status: 'active', payouts_enabled: true, verification: { individual: { status: 'approved' } } };
const page = (data: unknown[]) => ({ data, page_info: { has_next_page: false, end_cursor: null } });
/** Whop's read-only answers by path: the account, the worker's saved methods, and the country's methods. */
const whop = (account: Record<string, unknown> = worker, saved: unknown[] | Error = [{ id: 'potk_1', status: 'created' }]) => vi.fn(async (path: string): Promise<Record<string, unknown>> => {
  if (path.startsWith('/accounts/')) return account;
  if (path.startsWith('/payouts/methods')) { if (saved instanceof Error) throw saved; return page(saved); }
  return page([{ id: 'podst_1', delivery_type: 'bank_deposit' }]);
});
it('recognises the formerly ignored identity, restriction and dispute events', () => { for (const t of [...ACCOUNT_EVENTS, ...DISPUTE_EVENTS]) expect(isSafetyEvent(t)).toBe(true); expect(isSafetyEvent('payment.succeeded')).toBe(false); });
it('refreshes identity only from the retrieved owned live worker account', async () => { const f = fixture(); const read = whop(); const result = await handleWhopSafetyEvent('account.updated', { id: 'biz_worker' }, 'biz_worker', 'biz_platform', f.store, read, undefined, 'test-key'); expect(result.status).toBe(200); expect(f.updates.at(-1)).toMatchObject({ identity_verification_status: 'verified' }); expect(f.holds.map(h => h._active)).toEqual([true, false]); });
it('ignores unknown/unconfirmed workers instead of adopting sandbox accounts', async () => { const f = fixture(false); const read = vi.fn(); const result = await handleWhopSafetyEvent('account.updated', { id: 'biz_worker' }, 'biz_worker', 'biz_platform', f.store, read, undefined, 'test-key'); expect(result.body).toMatchObject({ ignored: true }); expect(read).not.toHaveBeenCalled(); expect(f.updates).toHaveLength(0); });
it('keeps a restriction when authoritative ownership is wrong', async () => { const f = fixture(); const result = await handleWhopSafetyEvent('account.updated', { id: 'biz_worker' }, 'biz_worker', 'biz_platform', f.store, async () => ({ ...worker, external_id: 'other' }), undefined, 'test-key'); expect(result.status).toBe(409); expect(f.holds.map(h => h._active)).toEqual([true]); expect(f.updates.some(u => 'identity_verification_status' in u)).toBe(false); });
it('does not trust an approved identity event when the retrieved account is restricted', async () => { const f = fixture(); await handleWhopSafetyEvent('identity_profile.approved', { account_id: 'biz_worker' }, 'biz_worker', 'biz_platform', f.store, whop({ ...worker, payouts_enabled: false }), undefined, 'test-key'); expect(f.holds.at(-1)?._active).toBe(true); });
it('records a dispute hold even when missing read permissions prevent verification', async () => { const f = fixture(); await expect(handleWhopSafetyEvent('dispute.created', { id: 'dspt_one', payment: { id: 'pay_one' } }, 'biz_platform', 'biz_platform', f.store, async () => { throw Error('forbidden'); }, 'test-key')).rejects.toThrow('forbidden'); expect(f.holds[0]).toMatchObject({ _active: true, _worker_id: 'worker' }); });
it('lost disputes remain held; only authoritative wins may lift their provider hold', async () => { for (const status of ['lost', 'won']) { const f = fixture(); await handleWhopSafetyEvent('dispute.updated', { id: 'dspt_one', payment: { id: 'pay_one' } }, 'biz_platform', 'biz_platform', f.store, async () => ({ id: 'dspt_one', account_id: 'biz_platform', status, payment: { id: 'pay_one' } }), 'test-key'); expect(f.holds.at(-1)?._active).toBe(status !== 'won'); } });
it('records Pro charge disputes as company reviews without blocking every worker', async () => { const f = fixture(true, false); const result = await handleWhopSafetyEvent('dispute.created', { id: 'dspt_pro', payment: { id: 'pay_pro' } }, 'biz_platform', 'biz_platform', f.store, async () => ({ id: 'pay_pro', account_id: 'biz_platform', metadata: { kind: 'pro' } }), 'test-key'); expect(result.body).toMatchObject({ company_review: true }); expect(f.store.rpc).toHaveBeenCalledWith('record_whop_company_review', expect.anything()); expect(f.holds.some(h => h._active === true)).toBe(false); });
it('payout_method.created: finds the worker by account, never by the method id, and records the re-read result', async () => {
  const f = fixture(), read = whop();
  expect((await handleWhopSafetyEvent('payout_method.created', { id: 'potk_1' }, 'biz_worker', 'biz_platform', f.store, read, undefined, 'test-key')).status).toBe(200);
  expect(read.mock.calls.map(c => c[0].split('?')[0])).toEqual(expect.arrayContaining(['/accounts/biz_worker', '/payouts/methods']));
  expect(Object.assign({}, ...f.updates)).toMatchObject({ whop_verification_status: 'approved', payout_method_saved_at: expect.any(String), payout_eligibility_status: 'eligible' });
  expect(f.holds.map(h => h._active)).toEqual([true, false]);
});
it('does not trust the event: no method on Whop means none is saved', async () => { const f = fixture(); await handleWhopSafetyEvent('payout_method.created', { id: 'potk_1' }, 'biz_worker', 'biz_platform', f.store, whop(worker, []), undefined, 'test-key'); expect(Object.assign({}, ...f.updates)).toMatchObject({ payout_method_saved_at: null }); });
it('asks for another delivery when the methods cannot be read, and clears stale evidence', async () => { const f = fixture(); await expect(handleWhopSafetyEvent('payout_method.created', { id: 'potk_1' }, 'biz_worker', 'biz_platform', f.store, whop(worker, new Error('timeout')), undefined, 'test-key')).rejects.toThrow(); expect(f.updates.at(-1)).toMatchObject({ payout_method_saved_at: null }); });
it.each(['action_required', 'processing'])('stores %s from a re-read identity profile', async status => { const f = fixture(); await handleWhopSafetyEvent('identity_profile.updated', { id: 'idpf_1' }, 'biz_worker', 'biz_platform', f.store, whop({ ...worker, verification: { individual: { status } } }), undefined, 'test-key'); expect(f.updates.at(-1)).toMatchObject({ whop_verification_status: status, identity_verification_status: 'unverified' }); expect(f.holds.at(-1)?._active).toBe(true); });
it('refuses an event whose account does not match its sender', async () => { const f = fixture(), read = whop(); expect((await handleWhopSafetyEvent('payout_method.created', { id: 'potk_1', account_id: 'biz_other' }, 'biz_worker', 'biz_platform', f.store, read, undefined, 'test-key')).status).toBe(400); expect(read).not.toHaveBeenCalled(); });

it('records deletion without relying on a provider lookup or a payout key', async () => {
  const f = fixture(), read = vi.fn();
  const result = await handleWhopSafetyEvent('account.deleted', { id: 'biz_worker' }, 'biz_worker', 'biz_platform', f.store, read);
  expect(result.body).toMatchObject({ restricted: true });
  expect(f.store.rpc).toHaveBeenCalledWith('worker_payout_check', expect.objectContaining({ _operation: 'delete', _worker: 'worker', _account: 'biz_worker' }));
  expect(read).not.toHaveBeenCalled();
});

it('never releases a hold when both the event and a won dispute omit payment identity', async () => {
  const f = fixture();
  const result = await handleWhopSafetyEvent('dispute.updated', { id: 'dspt_one' }, 'biz_platform', 'biz_platform',
    f.store, async () => ({ id: 'dspt_one', account_id: 'biz_platform', status: 'won' }), 'test-key');
  expect(result.body.restricted).toBe(true);
  expect(f.holds.map(h => h._active)).toEqual([true]);
});
