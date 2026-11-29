import { expect, it } from 'vitest';
import { isProUpsellVisit } from './pro-upsell';
it('checks eligibility on profile, stats, history and their existing account pages', () => {
  for (const page of ['/profile', '/stats', '/history', '/settings', '/dashboard', '/wallet']) expect(isProUpsellVisit(page)).toBe(true);
  for (const page of ['/', '/auth', '/admin', '/privacy', '/payout-setup']) expect(isProUpsellVisit(page)).toBe(false);
});