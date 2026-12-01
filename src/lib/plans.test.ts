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