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
import { ffo49ProviderError } from '../../supabase/functions/_shared/pro-promotion';
const coupon={account:{id:'biz_company'},product:{id:'prod_pro'},code:'ffo49',currency:'usd',promo_type:'flat_amount',amount_off:48,promo_duration_months:3,expires_at:'2027-02-28T18:30:00Z',status:'active'};
it('requires the existing provider coupon to match expiry before checkout',()=>{
 expect(ffo49ProviderError(coupon,'biz_company','prod_pro',Date.parse('2027-01-01T00:00:00Z'))).toBeNull();
 expect(ffo49ProviderError({...coupon,expires_at:null},'biz_company','prod_pro')).toContain('synchronised');
 expect(ffo49ProviderError({...coupon,amount_off:49},'biz_company','prod_pro')).not.toBeNull();
});
it('does not revalidate already redeemed renewal cycles against the expiry',()=>{
 expect(ffo49ProviderError({...coupon,status:'expired'},'biz_company','prod_pro',Date.parse('2027-03-01T00:00:00Z'))).toBeNull();
});
