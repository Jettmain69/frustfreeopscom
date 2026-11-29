import { expect, it } from 'vitest';
import { canPostOnPlan, isHighValue, PRO_SUBSCRIPTION } from './plans';
const config = { high_value_threshold: 100, worker_monthly_limit: 2, client_monthly_limit: 3 };
it('uses a strict above-$100 high-value boundary', () => {
  expect(isHighValue(100, config)).toBe(false);
  expect(isHighValue(100.01, config)).toBe(true);
  expect(isHighValue(null, config)).toBe(false);
});
it('allows Free clients below three counted tasks and Pro clients without a limit', () => {
  expect(canPostOnPlan({ plan: 'free', active_count: 2, config })).toBe(true);
  expect(canPostOnPlan({ plan: 'free', active_count: 3, config })).toBe(false);
  expect(canPostOnPlan({ plan: 'pro', active_count: 100, config })).toBe(true);
  expect(canPostOnPlan(null)).toBe(false);
});
it('sets Pro to $97 billed monthly', () => {
  expect(PRO_SUBSCRIPTION.amountUsd).toBe(97);
  expect(PRO_SUBSCRIPTION.interval).toBe('month');
});