import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { expect, it, vi } from 'vitest';
import { AuthContext } from '@/contexts/auth-context';
import PayoutSetup from './PayoutSetup';

vi.mock('@/integrations/supabase/client', () => ({ supabase: {} }));
vi.mock('@/components/app/AppHeader', () => ({ AppHeader: () => null }));

const screen = (over: object) => {
  const profile = { user_id: 'w', country: 'IN', state: 'Karnataka', whop_account_id: 'biz_1', whop_live_account_confirmed: false, whop_verification_status: 'approved',
    identity_verification_status: 'verified', payout_eligibility_status: 'eligible', payout_eligibility_reasons: [], payout_eligibility_checked_at: new Date().toISOString(),
    payout_method_status: null, payout_account_state: 'unknown', wallet_balance: 0, ...over };
  const value = { user: { id: 'w', email: 'w@example.test' }, profile, role: 'worker', roles: ['worker'], teamRole: null, viewOnly: false, loading: false, refreshProfile: async () => {}, switchRole: async () => {} };
  return renderToStaticMarkup(<AuthContext.Provider value={value as never}><QueryClientProvider client={new QueryClient()}><MemoryRouter><PayoutSetup /></MemoryRouter></QueryClientProvider></AuthContext.Provider>);
};

it.each(['unknown', 'checking'])('an old test approval still offers live verification (%s)', state => {
  const html = screen({ whop_account_environment: 'sandbox', payout_account_state: state });
  expect(html).toContain('Complete Payout Verification');
  expect(html).not.toContain('awaiting clearance');
});
it('a live approval without a destination asks only for the payout method', () => {
  expect(screen({ whop_account_environment: 'live', whop_live_account_confirmed: true, payout_account_state: 'active' })).toContain('Add a payout method');
});
