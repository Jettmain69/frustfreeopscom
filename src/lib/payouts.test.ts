import { describe, expect, it } from 'vitest';
import { WHOP_MODE, workerPayoutSetupComplete, workerPayoutVerified, workerWhopApproved } from './payouts';
const approved = { paid_work_confirmed_until: Date.now() + 60_000, whop_account_environment: WHOP_MODE as string, whop_live_account_confirmed: true, whop_account_id: 'acct_test', whop_verification_status: 'approved', identity_verification_status: 'verified', country: 'IN' as string | null, state: 'Karnataka' as string | null, payout_eligibility_status: 'eligible' as string | null, payout_account_state: 'active', payout_method_status: 'created', payout_check_started_at: new Date().toISOString(), payout_method_saved_at: new Date().toISOString() as string | null };
describe('worker payout eligibility', () => {
  it('unlocks only with an approved Whop account and synchronized identity', () => expect(workerPayoutVerified(approved)).toBe(true));
  it.each(['not_started', 'pending', 'processing', 'manual_review', 'action_required', 'rejected'])('keeps %s locked even with old identity approval', status => expect(workerPayoutVerified({ ...approved, whop_verification_status: status })).toBe(false));
  it('does not accept approval from the other Whop environment', () => expect(workerPayoutVerified({ ...approved, whop_account_environment: WHOP_MODE === 'sandbox' ? 'live' : 'sandbox' })).toBe(false));
  it('does not trust identity approval alone', () => expect(workerPayoutVerified({ ...approved, whop_account_id: null })).toBe(false));
  it('requires a freshly confirmed production account', () => expect(workerPayoutVerified({ ...approved, whop_live_account_confirmed: false })).toBe(false));
  it('waits for the stored identity synchronization', () => expect(workerPayoutVerified({ ...approved, identity_verification_status: 'unverified' })).toBe(false));
  it('needs a saved payout method before new paid work', () => expect(workerPayoutVerified({ ...approved, payout_method_saved_at: null })).toBe(false));
  it.each(['payout_unavailable', 'verification_unavailable', null])('does not open paid work while the country result is %s', payout_eligibility_status => expect(workerPayoutVerified({ ...approved, payout_eligibility_status })).toBe(false));
  it('applies the country rule even if the saved result says eligible, but keeps the withdrawal check', () => {
    const blocked = { ...approved, country: 'MZ', state: 'Gaza' };
    expect(workerPayoutVerified(blocked)).toBe(false);
    expect(workerWhopApproved(blocked)).toBe(true);
  });
});

it.each([10 * 60_000, 365 * 86400_000, -60000])('rejects stale or future evidence at %d ms', age => {
  const stamp = new Date(Date.now() - age).toISOString();
  expect(workerPayoutVerified({ ...approved, payout_check_started_at: stamp, payout_method_saved_at: stamp })).toBe(false);
});
it.each(['unknown', 'restricted', 'deleted', 'checking'])('rejects %s despite saved details', payout_account_state => {
  expect(workerPayoutVerified({ ...approved, payout_account_state })).toBe(false);
});

it.each([undefined, 0, Date.now() - 1])('denies an otherwise approved profile without current server clearance %s', paid_work_confirmed_until => {
  expect(workerPayoutVerified({ ...approved, paid_work_confirmed_until })).toBe(false);
});


describe('payout setup reminder state', () => {
  it('does not treat an expired browser clearance or an active recheck as missing setup', () => {
    expect(workerPayoutSetupComplete({ ...approved, paid_work_confirmed_until: 0 })).toBe(true);
    expect(workerPayoutSetupComplete({ ...approved, payout_account_state: 'checking', payout_method_status: null })).toBe(true);
    expect(workerPayoutVerified({ ...approved, paid_work_confirmed_until: 0 })).toBe(false);
  });

  it.each([
    { payout_method_saved_at: null },
    { payout_account_state: 'restricted' },
    { payout_eligibility_status: 'payout_unavailable' },
  ])('still reports incomplete setup for %j', over => {
    expect(workerPayoutSetupComplete({ ...approved, ...over })).toBe(false);
  });
});
