import { describe, expect, it, vi } from 'vitest';
import {
  acceptedDocuments, countryRule, decideEligibility, FRESH_MS, IncompleteAnswer, MAX_PAGES, pickPayoutMethod, readAllPages, readCountryMethods, readSavedMethod, shouldAskWhop, STALE_LIMIT_MS,
  summariseMethods, verificationStatus, type CountryAnswer, type PayoutMethod,
} from '../../supabase/functions/_shared/whop-country-eligibility';
import { payoutPopupText, payoutWays, profileEligibility, signupPayoutNotice } from './payout-country';
import { COUNTRIES, signupBasicsSchema, statesForCountry } from './signup';

// Expected values are written out from the owner's document (30 Dec 2026), not read from the code under test.
const KYC = ['AF', 'BY', 'CU', 'HT', 'IQ', 'IR', 'KP', 'LY', 'MM', 'MZ', 'RU', 'SD', 'SO', 'SS'];
const SANCTIONED = ['AF', 'BY', 'BI', 'CF', 'KM', 'CU', 'CD', 'ER', 'HT', 'IR', 'IQ', 'LS', 'LY', 'MM', 'KP', 'PS', 'PG', 'RU', 'SO', 'SS', 'SD', 'SY', 'VE', 'YE'];
const REGIONS = ['Crimea', 'Sevastopol', 'Donetsk', 'Luhansk', 'Zaporizhzhia', 'Kherson'];
const NOW = Date.parse('2026-12-30T12:00:00Z');
const method = (delivery_type: string, id = delivery_type, extra = {}) => ({ id: `podst_${id}`, name: id, delivery_type, quotes: null, required_fields: null, supports_standard_delivery: true, supports_instant_delivery: false, ...extra });
const page = (data: unknown[], next: string | null = null) => ({ data, page_info: { has_next_page: next !== null, end_cursor: next } });
const answer = (types: string[], ageMs = 0, over: Partial<CountryAnswer> = {}): CountryAnswer => {
  const methods = summariseMethods(types.map((t, i) => method(t, `${t}${i}`))), when = new Date(NOW - ageMs).toISOString();
  return { country: 'XX', methods, has_any: methods.has_any, has_bank: methods.has_bank, last_outcome: 'answered', answered_at: when, attempted_at: when, expires_at: new Date(NOW - ageMs + FRESH_MS).toISOString(), ...over };
};
const bank = answer(['bank_deposit']);
const decide = (country: string | null, state: string | null = 'Any', row: CountryAnswer | null = bank) => decideEligibility(country, state, row, NOW);

describe('Fixed country rules', () => {
  it.each(KYC)('%s: no identity checks, even where Whop lists payout methods', code => { expect(decide(code).eligibility).toBe('kyc_unavailable'); expect(countryRule(code, 'Any')).toContain('kyc_unavailable'); });
  it.each(SANCTIONED)('%s: sanctioned', code => { expect(countryRule(code, 'Any')).toContain('sanctioned'); expect(decide(code).eligibility).not.toBe('eligible'); });
  it('keeps the two lists separate and reports both reasons when both apply', () => {
    expect(countryRule('MZ', 'Gaza')).toEqual(['kyc_unavailable']);
    expect(countryRule('VE', 'Zulia')).toEqual(['sanctioned']);
    expect(countryRule('CU', 'Havana')).toEqual(['kyc_unavailable', 'sanctioned']);
  });
  it('restricts no other sign-up country', () => {
    const restricted = COUNTRIES.map(c => c.code).filter(code => code !== 'UA' && countryRule(code, statesForCountry(code)[0]).length);
    expect(restricted.sort()).toEqual([...new Set([...KYC, ...SANCTIONED])].sort());
  });
  it.each(REGIONS)('Ukraine: %s is restricted, whatever the letter case or spacing', region => { for (const value of [region, region.toUpperCase(), `  ${region.toLowerCase()} `]) expect(decide('UA', value).eligibility).toBe('region_restricted'); });
  it('also recognises the longer name of Crimea', () => expect(decide('UA', 'Autonomous Republic of Crimea').eligibility).toBe('region_restricted'));
  it('allows every other Ukrainian region, and all six restricted ones can be chosen at sign-up', () => {
    const regions = statesForCountry('UA');
    expect(regions).toEqual(expect.arrayContaining(REGIONS));
    expect(regions).toHaveLength(26);
    for (const region of regions.filter(r => !REGIONS.includes(r))) expect(decide('UA', region).eligibility, region).toBe('eligible');
  });
  it('asks for the region instead of passing or rejecting Ukraine without one', () => { for (const state of [null, '', '  ']) expect(decide('UA', state).eligibility).toBe('region_needed'); });
  it.each([['IN', null], ['IN', 'Karnataka'], ['NP', null], ['US', null]])('%s stays open (region %s)', (code, state) => expect(decide(code, state).eligibility).toBe('eligible'));
  it.each([null, '', 'India', 'I'])('treats country %s as missing', code => expect(decide(code).eligibility).toBe('country_missing'));
});

describe("Whop's payout answer", () => {
  it('Liberia: a complete empty answer means no payout method', () => expect(decide('LR', 'Bong', answer([])).eligibility).toBe('payout_unavailable'));
  it('Belize: other methods are enough, and bank transfer is never claimed', () => {
    const row = answer(['mobile_wallet', 'cryptocurrency']);
    expect(decide('BZ', 'Cayo', row).eligibility).toBe('eligible');
    expect(row.has_bank).toBe(false);
    expect(payoutWays(row.methods!)).toBe('Bank transfer is not available in your country. Whop lists cryptocurrency and mobile wallet instead.');
    expect(payoutWays(bank.methods!)).toBe('Bank transfer is available in your country.');
  });
  it('no answer at all is temporary, never a rejection', () => expect(decide('IN', 'Goa', null).eligibility).toBe('verification_unavailable'));
  it('leans on the last answer for up to 7 days, then becomes temporary', () => {
    const failed = { last_outcome: 'unavailable', attempted_at: new Date(NOW).toISOString() };
    expect(decide('IN', 'Goa', answer(['bank_deposit'], STALE_LIMIT_MS - 1000, failed)).eligibility).toBe('eligible');
    expect(decide('IN', 'Goa', answer(['bank_deposit'], STALE_LIMIT_MS, failed)).eligibility).toBe('verification_unavailable');
    expect(decide('LR', 'Bong', answer([], STALE_LIMIT_MS, failed)).eligibility).toBe('verification_unavailable');
  });
  it('asks once a day, waits after a failure and limits "Try again"', () => {
    const ask = (row: CountryAnswer | null, recheck = false) => shouldAskWhop(row, recheck, NOW), hour = 3_600_000, ago = (ms: number) => ({ last_outcome: 'unavailable', attempted_at: new Date(NOW - ms).toISOString() });
    expect(ask(null)).toBe(true);
    expect([ask(answer(['card'], 23 * hour)), ask(answer(['card'], 25 * hour))]).toEqual([false, true]);
    expect([ask(answer(['card'], 25 * hour, ago(60_000))), ask(answer(['card'], 25 * hour, ago(6 * 60_000)))]).toEqual([false, true]);
    expect([ask(answer(['card'], 30_000), true), ask(answer(['card'], 61_000), true)]).toEqual([false, true]);
  });
});

describe('Reading every page', () => {
  it('follows the cursor to the end and counts each kind', async () => {
    const get = vi.fn(async (path: string) => path.includes('amount=') ? page([]) : path.includes('after=B') ? page([method('mobile_wallet')]) : path.includes('after=A') ? page([method('bank_deposit', 'b2')], 'B') : page([method('bank_deposit', 'b1')], 'A'));
    const result = await readCountryMethods(get, 'biz_company', 'IN');
    expect(result).toMatchObject({ total: 3, has_any: true, has_bank: true, delivery_types: { bank_deposit: 2, mobile_wallet: 1 } });
    expect(get.mock.calls[0][0]).toBe('/payouts/supported_methods?account_id=biz_company&country=IN&first=100');
  });
  it('adds the example currency, fee and required details from the quote', async () => {
    const quotes = [{ destination_currency: 'inr', standard: { fee: 1.5, total_received: 98.5 }, instant: null }];
    const get = async (path: string) => page([method('bank_deposit', 'hdfc', path.includes('amount=') ? { quotes, required_fields: path.includes('supported_payout_method_id=podst_hdfc') ? [{ label: 'IFSC code', required: true }, { label: 'Message', required: false }] : null } : {})]);
    expect(await readCountryMethods(get, 'biz_company', 'IN')).toMatchObject({ currencies: ['INR'], example_fees: { min: 1.5, max: 1.5 }, required_fields: ['IFSC code'] });
  });
  it('keeps the answer when only the example quote fails', async () => {
    const get = async (path: string) => { if (path.includes('amount=')) throw new Error('500'); return page([method('bank_deposit')]); };
    expect(await readCountryMethods(get, 'biz_company', 'NP')).toMatchObject({ has_bank: true, currencies: [], example_fees: null });
  });
  it('a complete empty answer is empty, not an error', async () => expect(await readCountryMethods(async () => page([]), 'biz_company', 'LR')).toMatchObject({ total: 0, has_any: false, has_bank: false }));
  it.each([['403', 403], ['429', 429], ['500', 500]])('HTTP %s proves nothing', async (_name, status) => await expect(readAllPages(async () => { throw Object.assign(new Error('refused'), { status }); }, '/x?a=1')).rejects.toBeInstanceOf(IncompleteAnswer));
  it('a failure on page 2 discards page 1', async () => await expect(readCountryMethods(async path => { if (path.includes('after=')) throw new Error('timeout'); return page([method('bank_deposit')], 'A'); }, 'biz_company', 'IN')).rejects.toBeInstanceOf(IncompleteAnswer));
  it('stops on a repeated or missing cursor', async () => {
    const get = vi.fn(async () => page([method('card')], 'SAME'));
    await expect(readAllPages(get, '/x?a=1')).rejects.toThrow('repeated page');
    expect(get).toHaveBeenCalledTimes(2);
    await expect(readAllPages(async () => ({ data: [], page_info: { has_next_page: true, end_cursor: null } }), '/x?a=1')).rejects.toThrow('repeated page');
  });
  it('stops at the page limit', async () => { let n = 0; await expect(readAllPages(async () => page([], String(++n)), '/x?a=1')).rejects.toThrow('too many pages'); expect(n).toBe(MAX_PAGES); });
  it('times out instead of waiting for ever', async () => await expect(readAllPages(() => new Promise(() => {}), '/x?a=1', 20)).rejects.toThrow('timeout'));
  it.each([[null], ['<html>'], [{}], [{ data: {} }], [{ data: [] }], [{ data: [1], page_info: { has_next_page: false } }], [{ data: [], page_info: {} }]])('refuses a malformed answer %j', async body => await expect(readAllPages(async () => body, '/x?a=1')).rejects.toThrow('malformed'));
  it('refuses a method without a kind', () => expect(() => summariseMethods([{ id: 'podst_x' }])).toThrow(IncompleteAnswer));
  it.each(['created', 'active'])('a saved method that is %s counts, for paid work and for a withdrawal', async status => {
    const saved = { id: 'potk_1', status };
    expect(await readSavedMethod(async () => page([saved]), 'biz_w')).toBe(true);
    expect(pickPayoutMethod([saved])).toEqual(saved);
  });
  it.each(['rejected', 'expired', 'broken', 'deleted', 'disabled', 'failed', 'inactive', 'some_new_state', 'Active', '', null, undefined])('a saved method with the state %s never counts, even as the default', async status => {
    const saved = { id: 'potk_1', is_default: true, status } as PayoutMethod;
    expect(await readSavedMethod(async () => page([saved]), 'biz_w')).toBe(false);
    expect(pickPayoutMethod([saved])).toBeNull();
    expect(pickPayoutMethod([saved, { id: 'potk_2', status: 'active' }])?.id).toBe('potk_2');
  });
  it('no saved method, or one without an ID, does not count', async () => {
    expect(await readSavedMethod(async () => page([]), 'biz_w')).toBe(false);
    expect(await readSavedMethod(async () => page([{ status: 'active' }]), 'biz_w')).toBe(false);
  });
});

describe('Identity', () => {
  it.each(['not_started', 'pending', 'processing', 'manual_review', 'action_required', 'approved', 'rejected'])('keeps the state %s', status => expect(verificationStatus(status)).toBe(status));
  it('never reads an unknown state as approval', () => expect([verificationStatus('Approved!'), verificationStatus(undefined)]).toEqual(['pending', 'not_started']));
  it.each(KYC)('%s accepts no document', code => expect(acceptedDocuments(code)).toEqual([]));
  it.each([['AD', ['drivers', 'residence_permit', 'passport']], ['ER', ['id_card', 'passport']], ['FM', ['drivers', 'residence_permit', 'passport']], ['VA', ['passport']], ['TV', ['drivers', 'passport']], ['BZ', ['id_card', 'drivers', 'passport']], ['LR', ['id_card', 'drivers', 'passport']], ['IN', ['id_card', 'drivers', 'residence_permit', 'passport']]])('%s accepts its documented types', (code, documents) => expect(acceptedDocuments(code)).toEqual(documents));
});

describe('Registration', () => {
  it('still accepts every country for clients and workers', () => {
    expect(COUNTRIES).toHaveLength(200);
    for (const { code } of COUNTRIES) for (const role of ['client', 'worker']) expect(signupBasicsSchema.safeParse({ name: 'Test', email: 'test@example.com', password: 'x', role, country: code, state: statesForCountry(code)[0] }).success, `${role} ${code}`).toBe(true);
  });
  it('shows the notice to workers only, and in Ukraine only for a restricted region', () => {
    expect(signupPayoutNotice('worker', 'MZ', '')).toContain('in your country');
    expect(signupPayoutNotice('client', 'MZ', '')).toBeNull();
    expect(signupPayoutNotice('worker', 'IN', '')).toBeNull();
    expect([signupPayoutNotice('worker', 'UA', ''), signupPayoutNotice('worker', 'UA', 'Lviv')]).toEqual([null, null]);
    expect(signupPayoutNotice('worker', 'UA', 'Crimea')).toContain('in your region');
  });
  it('uses the fixed rule before a saved result, and never words a failed check as a refusal', () => {
    expect(profileEligibility({ country: 'RU', state: 'Moscow', payout_eligibility_status: 'eligible' })).toBe('kyc_unavailable');
    expect(profileEligibility({ country: 'IN', state: null, payout_eligibility_status: null })).toBeNull();
    expect(payoutPopupText('verification_unavailable').title).toBe('Complete your profile');
    expect(payoutPopupText('sanctioned').title).toContain('not supported');
  });
});
