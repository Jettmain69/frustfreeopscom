import { expect, it } from 'vitest';
import { isHighValue, PRO_SUBSCRIPTION } from './plans';
const config = { high_value_threshold: 100 };
it('uses a strict above-$100 high-value boundary', () => {
  expect(isHighValue(100, config)).toBe(false);
  expect(isHighValue(100.01, config)).toBe(true);
  expect(isHighValue(null, config)).toBe(false);
});
it('sets regular Client Pro to $97 a month without an automatic introductory discount', () => {
  expect(PRO_SUBSCRIPTION).not.toHaveProperty('introAmountUsd');
  expect(PRO_SUBSCRIPTION.amountUsd).toBe(97);
  expect(PRO_SUBSCRIPTION.interval).toBe('month');
});
import { workerHasFullAccess } from './plans';
import { proBenefits, PRO_CHECKOUT_URL } from './pro-upsell';
import { readFileSync } from 'node:fs';
it('uses the supplied Whop plan for the public link and account-tagged checkout', () => {
  expect(PRO_CHECKOUT_URL).toBe('https://sandbox.whop.com/frustfreeops/ffo-pro-subscription/');
  const source = readFileSync(new URL('../../supabase/functions/whop-checkout/index.ts', import.meta.url), 'utf8');
  const planId = source.match(/const PRO_PLAN_ID = '([^']+)'/)?.[1];
  expect(planId).toBe('plan_EP0pNyPMr0RBI');
  expect(source).toContain("variant_id: PRO_PLAN_ID, metadata: { kind: 'pro', user_id: userId }");
});
it('gives every worker the full task board while Worker Pro is paused', () => {
  expect(workerHasFullAccess('pro')).toBe(true);
  expect(workerHasFullAccess('free')).toBe(true);
  expect(workerHasFullAccess(null)).toBe(true);
});
it('offers Pro to clients only while Worker Pro is paused', () => {
  expect(proBenefits('worker')).toHaveLength(0);
  expect(proBenefits('client').length).toBeGreaterThan(0);
});
import { PLAN_OUTLINE } from './plans';
it('keeps Client Pro as the only paid plan that is live; Worker Pro and Managed Hiring stay locked', () => {
  const locked = PLAN_OUTLINE.filter(p => p.locked).map(p => p.key);
  expect(locked).toEqual(['worker-pro', 'managed-hiring']);
  expect(PLAN_OUTLINE.filter(p => !p.locked && p.price !== 'Free').map(p => p.key)).toEqual(['client-pro']);
});
it('never advertises a not-yet-available feature as a Pro benefit', () => {
  const soon = PLAN_OUTLINE.flatMap(p => p.features).filter(f => f.soon).map(f => f.text);
  expect(proBenefits('client').some(b => soon.includes(b))).toBe(false);
});
import { CLIENT_PLAN_COMPARISON } from './plans';
it('gives Client Free the five standard features and keeps the five extras for Client Pro', () => {
  expect(CLIENT_PLAN_COMPARISON.filter(r => r.free).map(r => r.feature)).toEqual(['Unlimited task postings', 'Access to standard workers', 'Secure payments and transactions', 'Project tracking and management', 'Reviews, ratings and dispute support']);
  expect(CLIENT_PLAN_COMPARISON.filter(r => !r.free).map(r => r.feature)).toEqual(['Featured Task Placement', 'Direct Worker Invitations', 'Flexible Project Scheduling', 'Priority Worker Support', 'Free Worker Replacement Assistance']);
});
