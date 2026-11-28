import { describe, expect, it } from 'vitest';
import { withdrawalSchema, PAYOUT_PREFERENCES } from './wallet';
describe('worker withdrawal rules', () => {
 it('allows a withdrawal equal to the available balance', () => expect(withdrawalSchema(50).parse('50.00')).toBe(50));
 it('rejects amounts above the available balance', () => expect(withdrawalSchema(50).safeParse('50.01').success).toBe(false));
 it('rejects zero and negative requests', () => { for (const value of ['0','-1']) expect(withdrawalSchema(50).safeParse(value).success).toBe(false); });
 it('rejects fractions smaller than a cent', () => expect(withdrawalSchema(50).safeParse('1.001').success).toBe(false));
 it('offers Instant, Weekly and Monthly preferences', () => expect(PAYOUT_PREFERENCES.map(p => p.value)).toEqual(['instant','weekly','monthly']));
});
