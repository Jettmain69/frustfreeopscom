import { expect, it } from 'vitest';
import { isHighValue, PRO_SUBSCRIPTION } from './plans';
const config = { high_value_threshold: 100 };
it('uses a strict above-$100 high-value boundary', () => {
  expect(isHighValue(100, config)).toBe(false);
  expect(isHighValue(100.01, config)).toBe(true);
  expect(isHighValue(null, config)).toBe(false);
});
it('sets Pro to $97 billed monthly', () => {
  expect(PRO_SUBSCRIPTION.amountUsd).toBe(97);
  expect(PRO_SUBSCRIPTION.interval).toBe('month');
});
import { workerHasFullAccess } from './plans';
import { proBenefits } from './pro-upsell';
it('gives every worker the full task board while Worker Pro is paused', () => {
  expect(workerHasFullAccess('pro')).toBe(true);
  expect(workerHasFullAccess('free')).toBe(true);
  expect(workerHasFullAccess(null)).toBe(true);
});
it('offers Pro to clients only while Worker Pro is paused', () => {
  expect(proBenefits('worker')).toHaveLength(0);
  expect(proBenefits('client').length).toBeGreaterThan(0);
});
