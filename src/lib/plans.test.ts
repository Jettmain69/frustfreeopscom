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
import { proBenefits } from './pro-upsell';
import { readFileSync } from 'node:fs';
it('starts account-linked checkout from every subscription action', () => {
  for (const file of ['./pro-upsell.ts', '../components/ProUpsellPopup.tsx', '../pages/UpgradePro.tsx',
    '../components/ProUpgradeButton.tsx', '../components/client-tools/ClientTools.tsx']) {
    expect(readFileSync(new URL(file, import.meta.url), 'utf8')).not.toMatch(/PRO_CHECKOUT_URL|whop[.]com[/](checkout|frustfreeops)/i);
  }
  for (const file of ['../components/ProUpgradeButton.tsx', '../components/client-tools/ClientTools.tsx']) {
    expect(readFileSync(new URL(file, import.meta.url), 'utf8')).toContain('startClientProCheckout');
  }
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
it('gives Client Free the five standard features and lists the available Pro Client Tools', () => {
  expect(CLIENT_PLAN_COMPARISON.filter(r => r.free).map(r => r.feature)).toEqual(['Unlimited task postings', 'Access to standard workers', 'Secure payments and transactions', 'Project tracking and management', 'Reviews, ratings and dispute support']);
  expect(CLIENT_PLAN_COMPARISON.filter(r => !r.free).map(r => r.feature)).toEqual(['Task Templates', 'Recurring Tasks', 'Spending Insights', 'Preferred Workers', 'Quotations']);
});
