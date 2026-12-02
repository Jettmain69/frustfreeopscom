import { expect, it } from 'vitest';
import { PRO_PROMOTION, isProPromotionActive } from './pro-promotion';

it('offers BETA49 at $49/month for 3 months followed by $97/month', () => {
  expect(PRO_PROMOTION.code).toBe('BETA49');
  expect(PRO_PROMOTION.amountUsd).toBe(49);
  expect(PRO_PROMOTION.discountedMonths).toBe(3);
  expect(PRO_PROMOTION.renewalAmountUsd).toBe(97);
});

it('shows the promotion for exactly 30 days, never before launch or at/after expiry', () => {
  const start = Date.parse('2026-12-02T10:19:12Z');
  const end = Date.parse('2027-01-01T10:19:12Z');
  expect(Date.parse(PRO_PROMOTION.endsAt) - Date.parse(PRO_PROMOTION.startsAt)).toBe(30 * 24 * 60 * 60 * 1000);
  expect(isProPromotionActive(start - 1)).toBe(false);
  expect(isProPromotionActive(start)).toBe(true);
  expect(isProPromotionActive(end - 1)).toBe(true);
  expect(isProPromotionActive(end)).toBe(false);
  expect(isProPromotionActive(end + 1)).toBe(false);
});