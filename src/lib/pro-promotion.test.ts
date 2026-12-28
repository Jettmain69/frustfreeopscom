import { expect, it } from 'vitest';
import { PRO_PROMOTION, isProPromotionActive } from './pro-promotion';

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
import { ffo49ProviderError, FFO49_ID, PRO_PRODUCT, PRO_VARIANT, proCheckoutError, proCheckoutKey } from '../../supabase/functions/_shared/pro-promotion';

const variant = {
  id: PRO_VARIANT, product: {id:PRO_PRODUCT}, account:{id:'owner'}, visibility:'visible',
  release_method:'buy_now', unlimited_stock:true, currency:'usd', billing_type:'renewal',
  billing_period:30, initial_price:0, initial_price_due:{currency:'usd',amount:'97.00'},
  renewal_price:97, trial_period_days:null, allow_multiple_quantity:false,
  adaptive_pricing_enabled:true, collect_tax:true, tax_type:'exclusive',
};
const coupon = {
  id:FFO49_ID, account:{id:'owner'}, product:{id:PRO_PRODUCT}, code:'ffo49', currency:'usd',
  promo_type:'flat_amount', amount_off:48, duration:'repeating', promo_duration_months:3,
  existing_memberships_only:false, churned_users_only:false, unlimited_stock:true,
  expires_at:'2027-02-28T18:30:00Z', status:'active',
};
const end = Date.parse('2027-03-01T00:00:00+05:30');
it('checks the three discounted cycles against the current monthly variant', () => {
  expect(ffo49ProviderError(coupon,'owner',variant,end-1)).toBeNull();
  expect([1,2,3,4].map(n => variant.renewal_price -
    (n <= coupon.promo_duration_months ? coupon.amount_off : 0))).toEqual([49,49,49,97]);
  expect(ffo49ProviderError(coupon,'owner',variant,end)).toContain('expired');
  expect(ffo49ProviderError(coupon,'owner',{...variant,id:'plan_qDwTYc6bkczpv'},end-1)).toBeTruthy();
});
it.each([{product:{id:'prod_5MAjNkQY3PqfI'}}, {account:{id:'other'}}, {id:'other'},
  {expires_at:null}, {expires_at:'2027-02-28T00:00:00Z'}, {status:'expired'}, {duration:'forever'},
  {amount_off:49}, {promo_duration_months:4}, {existing_memberships_only:true},
  {unlimited_stock:false, stock:1, uses:1}])('blocks invalid coupon %j', change => {
  expect(ffo49ProviderError({...coupon,...change},'owner',variant,end-1)).toBeTruthy();
});
it('rejects promo intent even alongside standard consent and keeps retry keys stable', () => {
  const standard = {kind:'pro', consent:'standard_usd_97_monthly'};
  expect(proCheckoutError(standard)).toBeNull();
  for (const field of ['promoCode','promo_code','coupon','consent']) {
    expect(proCheckoutError({...standard,[field]:'FFO49'})).toContain('No checkout');
  }
  expect(proCheckoutKey('alice')).toBe('pro-plan_q9ODomuHBHh3Y-alice');
  expect(proCheckoutKey('alice')).not.toBe(proCheckoutKey('bob'));
});
