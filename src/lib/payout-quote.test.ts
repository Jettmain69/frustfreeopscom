import { expect, it } from 'vitest';
import { payoutQuoteToken } from '../../supabase/functions/_shared/payout-flow';
const now = Date.parse('2027-01-01T00:00:00Z');
const usd = (amount: string) => ({ amount, currency: 'usd', decimals: 2 });
const quote = { quote_token: 'signed', amount: usd('10.00'), fee: usd('0.50'), net_amount: usd('9.50'), destination_amount: { amount: '780.00', currency: 'inr' }, payout_method_id: 'potk_1', expires_at: '2027-01-01T00:05:00Z' };
const token = (change: Record<string, unknown> = {}) => payoutQuoteToken({ ...quote, ...change }, 10, 'potk_1', now);

it('uses a valid quote for exactly this withdrawal', () => expect(token()).toBe('signed'));
it('refuses a quote that expired, or is for another amount, currency or bank account', () => {
  for (const wrong of [{ expires_at: '2026-12-31T23:59:59Z' }, { expires_at: undefined }, { amount: usd('11.00') }, { amount: { amount: '10.00', currency: 'inr' } }, { payout_method_id: 'potk_2' }]) expect(token(wrong)).toBeNull();
});
it('refuses a quote whose fee and payout do not add up, or that pays nothing', () => {
  for (const wrong of [{ fee: usd('3.00') }, { net_amount: usd('0.00'), fee: usd('10.00') }, { fee: usd('-1.00'), net_amount: usd('11.00') }, { destination_amount: null }, { quote_token: '' }]) expect(token(wrong)).toBeNull();
  expect(payoutQuoteToken(null, 10, 'potk_1', now)).toBeNull();
});
