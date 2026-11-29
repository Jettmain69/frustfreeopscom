import { describe, expect, it } from 'vitest';
import { workerPayoutVerified } from './payouts';
const approved = { whop_account_environment: 'live', whop_account_id: 'acct_test', whop_verification_status: 'approved', identity_verification_status: 'verified' };
describe('worker payout eligibility', () => {
  it('unlocks only with an approved Whop account and synchronized identity', () => expect(workerPayoutVerified(approved)).toBe(true));
  it.each(['not_started', 'pending', 'manual_review', 'rejected'])('keeps %s locked even with old identity approval', status => expect(workerPayoutVerified({ ...approved, whop_verification_status: status })).toBe(false));
  it('does not accept sandbox approval', () => expect(workerPayoutVerified({ ...approved, whop_account_environment: 'sandbox' })).toBe(false));
  it('does not trust identity approval alone', () => expect(workerPayoutVerified({ ...approved, whop_account_id: null })).toBe(false));
  it('waits for the stored identity synchronization', () => expect(workerPayoutVerified({ ...approved, identity_verification_status: 'unverified' })).toBe(false));
});
