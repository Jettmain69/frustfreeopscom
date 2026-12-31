import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { AuthContext, type Profile } from '@/contexts/auth-context';
import { WHOP_MODE } from '@/lib/payouts';
import { PayoutSetupNotice } from './PayoutSetupNotice';

const completeProfile = {
  whop_account_environment: WHOP_MODE,
  whop_live_account_confirmed: true,
  whop_account_id: 'biz_worker',
  whop_verification_status: 'approved',
  identity_verification_status: 'verified',
  country: 'IN',
  state: 'Karnataka',
  payout_eligibility_status: 'eligible',
  payout_account_state: 'active',
  payout_method_status: 'created',
  payout_check_started_at: new Date().toISOString(),
  payout_method_saved_at: new Date().toISOString(),
  paid_work_confirmed_until: Date.now() + 60_000,
} as unknown as Profile;

function renderNotice(profile: Profile) {
  return renderToStaticMarkup(
    <MemoryRouter>
      <AuthContext.Provider value={{
        user: null,
        profile,
        role: 'worker',
        roles: ['worker'],
        switchRole: async () => {},
        teamRole: null,
        viewOnly: false,
        loading: false,
        refreshProfile: async () => {},
      }}>
        <PayoutSetupNotice />
      </AuthContext.Provider>
    </MemoryRouter>,
  );
}

describe('PayoutSetupNotice', () => {
  it.each([
    { paid_work_confirmed_until: 0 },
    { payout_account_state: 'checking', payout_method_status: null },
  ])('stays hidden during a routine payout recheck: %j', over => {
    expect(renderNotice({ ...completeProfile, ...over })).toBe('');
  });

  it('still appears when the worker has not saved a payout method', () => {
    expect(renderNotice({ ...completeProfile, payout_method_saved_at: null })).toContain('Complete your profile');
  });
});
