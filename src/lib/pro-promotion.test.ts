import { expect, it, vi } from 'vitest';
import { PRO_PROMOTION, isProPromotionActive } from './pro-promotion';
import { activeFfo49, ffo49ProviderError, hostedFfo49Error, readFfo49, proPlanError, standardProError, withFfo49 } from '../../supabase/functions/_shared/pro-promotion';

it('offers FFO49 at $49/month for 3 months followed by $97/month', () => {
  expect(PRO_PROMOTION.code).toBe('FFO49');
  expect(PRO_PROMOTION.amountUsd).toBe(49);
  expect(PRO_PROMOTION.discountedMonths).toBe(3);
  expect(PRO_PROMOTION.renewalAmountUsd).toBe(97);
});

it('stops new redemptions exactly at 1 March 2027 midnight IST', () => {
  const start = Date.parse('2026-12-02T10:19:12Z');
  const end = Date.parse('2027-03-01T00:00:00+05:30');
  expect(Date.parse(PRO_PROMOTION.endsAt)).toBe(Date.parse('2027-02-28T18:30:00Z'));
  expect(isProPromotionActive(start - 1)).toBe(false);
  expect(isProPromotionActive(start)).toBe(true);
  expect(isProPromotionActive(end - 1)).toBe(true);
  expect(isProPromotionActive(end)).toBe(false);
  expect(isProPromotionActive(end + 1)).toBe(false);
  expect(isProPromotionActive(Date.parse('2027-02-01T00:00:00Z'))).toBe(true);
});

const beforeEnd = Date.parse('2027-01-01T00:00:00Z'), afterEnd = Date.parse('2027-03-01T00:00:00Z');
const coupon = { id: 'promo_new', account: { id: 'biz_company' }, product: { id: 'prod_pro' }, code: 'ffo49', currency: 'usd', promo_type: 'flat_amount', amount_off: 48, promo_duration_months: 3, expires_at: null, status: 'active' };
const plan = { id: 'plan_pro', account: { id: 'biz_company' }, product: { id: 'prod_pro' }, currency: 'usd', billing_type: 'renewal', billing_period: 30, renewal_price: 97, initial_price: 0 };

it('uses the active coupon, not an archived one with the same name', () => {
  expect(activeFfo49([{ ...coupon, id: 'promo_old', status: 'archived' }, coupon])?.id).toBe('promo_new');
  expect(activeFfo49([{ ...coupon, status: 'archived' }])).toBeUndefined();
});
it('opens checkout only while the coupon gives $48 off for three months on this product', () => {
  const check = (change: Record<string, unknown>) => ffo49ProviderError({ ...coupon, ...change }, 'biz_company', 'prod_pro', beforeEnd);
  expect(check({})).toBeNull();
  expect(check({ product: null })).toBeNull();
  for (const wrong of [{ amount_off: 51 }, { promo_duration_months: 1 }, { currency: 'inr' }, { promo_type: 'percentage' }, { product: { id: 'prod_old' } }, { account: { id: 'biz_other' } }, { account: undefined }, { status: 'archived' }]) expect(check(wrong)).not.toBeNull();
  expect(ffo49ProviderError(null, 'biz_company', 'prod_pro', beforeEnd)).not.toBeNull();
});
it('refuses new redemptions after the deadline even if the coupon was left active', () => {
  expect(ffo49ProviderError(coupon, 'biz_company', 'prod_pro', afterEnd)).toContain('ended');
  expect(ffo49ProviderError(null, 'biz_company', 'prod_pro', afterEnd)).toBeNull();
});
it('accepts only the owner\'s $97 monthly plan', () => {
  expect(proPlanError(plan, 'biz_company', 'plan_pro')).toBeNull();
  for (const wrong of [{ renewal_price: 49 }, { billing_period: 365 }, { currency: 'inr' }, { initial_price: 10 }, { id: 'plan_other' }, { account: { id: 'biz_other' } }]) expect(proPlanError({ ...plan, ...wrong }, 'biz_company', 'plan_pro')).not.toBeNull();
});
it('puts FFO49 on the checkout link until the deadline', () => {
  expect(withFfo49('https://whop.com/checkout/ch_x/', beforeEnd)).toBe('https://whop.com/checkout/ch_x/?promoCode=FFO49');
  expect(withFfo49('https://whop.com/checkout/ch_x/', afterEnd)).toBe('https://whop.com/checkout/ch_x/');
});
it('lets a code with its own end date stop the discount without closing standard checkout', () => {
  const dated = { ...coupon, expires_at: '2027-02-28T18:30:00Z' };
  expect(ffo49ProviderError(dated, 'biz_company', 'prod_pro', beforeEnd)).toBeNull();
  expect(ffo49ProviderError(dated, 'biz_company', 'prod_pro', afterEnd)).toBeNull();
  expect(ffo49ProviderError({ ...coupon, expires_at: '2026-12-31T00:00:00Z' }, 'biz_company', 'prod_pro', beforeEnd)).not.toBeNull();
});

it('binds standard consent to the live product, variant and tax terms', () => {
  const variant = { ...plan, id: 'plan_q9ODomuHBHh3Y', product: { id: 'prod_v3Ity8E1aPbUe' }, adaptive_pricing_enabled: true, tax_type: 'exclusive', collect_tax: true };
  expect(standardProError(variant, 'biz_company', variant.id)).toBeNull();
  for (const diff of [{ id: 'plan_other' }, { product: { id: 'prod_beta' } }, { trial_period_days: 7 }, { initial_price: null }, { collect_tax: false }, { adaptive_pricing_enabled: false }, { tax_type: 'inclusive' }]) {
    expect(standardProError({ ...variant, ...diff }, 'biz_company', variant.id)).not.toBeNull();
  }
});


const hostedCoupon = { ...coupon, expires_at: '2027-02-28T18:30:00.000Z', unlimited_stock: true, one_per_customer: true, new_users_only: false, churned_users_only: false, existing_memberships_only: false };
it('allows anyone eligible for Client Pro to redeem once through 28 February, with no new-user restriction', () => {
  expect(hostedFfo49Error(hostedCoupon, 'biz_company', 'prod_pro', beforeEnd)).toBeNull();
  expect(hostedFfo49Error(hostedCoupon, 'biz_company', 'prod_pro', Date.parse('2027-02-28T18:30:00Z') - 1)).toBeNull();
  expect(hostedFfo49Error(hostedCoupon, 'biz_company', 'prod_pro', Date.parse('2027-02-28T18:30:00Z'))).toContain('ended');
});
it('fails closed if expiry, product or unlimited eligibility changes at Whop', () => {
  for (const change of [{ expires_at: null }, { expires_at: '2027-03-02T00:00:00Z' }, { product: null }, { new_users_only: true }, { churned_users_only: true }, { existing_memberships_only: true }, { unlimited_stock: false }, { one_per_customer: false }, { amount_off: 51 }, { promo_duration_months: 1 }]) {
    expect(hostedFfo49Error({ ...hostedCoupon, ...change }, 'biz_company', 'prod_pro', beforeEnd)).not.toBeNull();
  }
});
it('reads the active coupon on a later page and retrieves its authoritative details', async () => {
  const read = vi.fn().mockResolvedValueOnce({ data: [{ ...coupon, status: 'archived' }], page_info: { has_next_page: true, end_cursor: 'next' } })
    .mockResolvedValueOnce({ data: [hostedCoupon], page_info: { has_next_page: false } }).mockResolvedValueOnce(hostedCoupon);
  expect(await readFfo49(read, 'biz_company')).toEqual(hostedCoupon);
  expect(read.mock.calls[1][0]).toContain('after=next');
  expect(read.mock.calls[2][0]).toBe('/promo_codes/promo_new');
});
it('refuses unverifiable coupon lists rather than silently opening full-price checkout', async () => {
  await expect(readFfo49(vi.fn().mockResolvedValue({ data: null }), 'biz_company')).rejects.toThrow();
  await expect(readFfo49(vi.fn().mockResolvedValue({ data: [], page_info: { has_next_page: true } }), 'biz_company')).rejects.toThrow();
  expect(await readFfo49(vi.fn().mockResolvedValue({ data: [], page_info: { has_next_page: false } }), 'biz_company')).toBeNull();
});
