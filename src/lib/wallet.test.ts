import { describe, expect, it } from 'vitest';
import { withdrawalSchema, PAYOUT_PREFERENCES } from './wallet';
describe('worker withdrawal rules', () => {
 it('allows a withdrawal equal to the available balance', () => expect(withdrawalSchema(50).parse('50.00')).toBe(50));
 it('rejects amounts above the available balance', () => expect(withdrawalSchema(50).safeParse('50.01').success).toBe(false));
 it('rejects amounts under the $10 minimum', () => { for (const value of ['0','-1','9.99']) expect(withdrawalSchema(50).safeParse(value).success).toBe(false); });
 it('rejects fractions smaller than a cent', () => expect(withdrawalSchema(50).safeParse('10.001').success).toBe(false));
 it('offers Instant, Weekly and Monthly preferences', () => expect(PAYOUT_PREFERENCES.map(p => p.value)).toEqual(['instant','weekly','monthly']));
 it("sets the minimum withdrawal at $10.00", () => expect(withdrawalSchema(50).parse("10.00")).toBe(10));
});
