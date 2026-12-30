import { describe, expect, it } from 'vitest';
import { MIN_WITHDRAWAL, withdrawalSchema, PAYOUT_PREFERENCES } from './wallet';
import { MIN_WITHDRAWAL as SERVER_MIN, payoutAmountError } from '../../supabase/functions/_shared/payout-flow';
describe('worker withdrawal rules', () => {
 it('allows a withdrawal equal to the available balance', () => expect(withdrawalSchema(50).parse('50.00')).toBe(50));
 it('rejects amounts above the available balance', () => expect(withdrawalSchema(50).safeParse('50.01').success).toBe(false));
 it('rejects amounts under the $5 minimum', () => { for (const value of ['0','-1','4.99']) expect(withdrawalSchema(50).safeParse(value).success).toBe(false); });
 it('rejects fractions smaller than a cent', () => expect(withdrawalSchema(50).safeParse('10.001').success).toBe(false));
 it('offers Instant, Weekly and Monthly preferences', () => expect(PAYOUT_PREFERENCES.map(p => p.value)).toEqual(['instant','weekly','monthly']));
 it('allows a $5.00 withdrawal, on the screen and on the server alike', () => { expect(withdrawalSchema(5).parse('5.00')).toBe(5); expect(SERVER_MIN).toBe(MIN_WITHDRAWAL); });
});
describe("the saved bank's own limits", () => {
 const bank = (min_limit: number, standard: object | null = { fee: 1.5 }) => ({ quote: { min_limit, max_limit: 1000, standard } });
 it('stops an amount below the bank minimum before any money moves', () => { expect(payoutAmountError(bank(10), 5)).toContain('$10.00 or more'); expect(payoutAmountError(bank(10), 10)).toBeNull(); expect(payoutAmountError(bank(10), 1000.01)).toContain('up to $1000.00'); });
 it('lets $5 through when the bank accepts it', () => expect(payoutAmountError(bank(3.5), 5)).toBeNull());
 it('refuses a small amount that Whop did not confirm, without blocking $10 or more', () => { for (const m of [undefined, { quote: null }, bank(1, null)]) { expect(payoutAmountError(m, 5)).toContain('could not confirm'); expect(payoutAmountError(m, 10)).toBeNull(); } });
});
