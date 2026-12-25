import { describe, expect, it } from 'vitest';
import { WHOP_MODE, workerPayoutVerified } from './payouts';
const approved = { whop_account_environment: WHOP_MODE as string, whop_live_account_confirmed: true, whop_account_id: 'acct_test', whop_verification_status: 'approved', identity_verification_status: 'verified' };
describe('worker payout eligibility', () => {
  it('unlocks only with an approved Whop account and synchronized identity', () => expect(workerPayoutVerified(approved)).toBe(true));
  it.each(['not_started', 'pending', 'manual_review', 'rejected'])('keeps %s locked even with old identity approval', status => expect(workerPayoutVerified({ ...approved, whop_verification_status: status })).toBe(false));
  it('does not accept approval from the other Whop environment', () => expect(workerPayoutVerified({ ...approved, whop_account_environment: WHOP_MODE === 'sandbox' ? 'live' : 'sandbox' })).toBe(false));
  it('does not trust identity approval alone', () => expect(workerPayoutVerified({ ...approved, whop_account_id: null })).toBe(false));
  it('requires a freshly confirmed production account', () => expect(workerPayoutVerified({ ...approved, whop_live_account_confirmed: false })).toBe(false));
  it('waits for the stored identity synchronization', () => expect(workerPayoutVerified({ ...approved, identity_verification_status: 'unverified' })).toBe(false));
});
