import { expect, it } from 'vitest';
import { isPremiumPrice, premiumWorkerEligible, PREMIUM_SUBSCRIPTION } from './premium';
it('sets premium membership to $97 billed every month', () => {
  expect(PREMIUM_SUBSCRIPTION.amountUsd).toBe(97);
  expect(PREMIUM_SUBSCRIPTION.interval).toBe('month');
});
it('classifies $700 and above as premium projects', () => {
  expect(isPremiumPrice(699.99)).toBe(false);
  expect(isPremiumPrice(700)).toBe(true);
  expect(isPremiumPrice(1000)).toBe(true);
});
it('requires subscription membership, verified payouts, and configured high-rating criteria', () => {
  expect(premiumWorkerEligible(true,5,null,true)).toBe(false);
  expect(premiumWorkerEligible(false,5,4.5,true)).toBe(false);
  expect(premiumWorkerEligible(true,5,4.5,false)).toBe(false);
  expect(premiumWorkerEligible(true,4.4,4.5,true)).toBe(false);
  expect(premiumWorkerEligible(true,4.5,4.5,true)).toBe(true);
});