import { PLAN_OUTLINE, WORKER_PRO_ENABLED } from './plans';
// The owner's Whop page for Client Pro (set 25 Dec 2026); every Pro subscription button opens this link.
const checkout = 'https://whop.com/frustfreeops/beta-launch-ffo-pro-subscription/';
export const PRO_CHECKOUT_URL = (() => {
  if (!checkout) return null;
  try {
    const url = new URL(checkout);
    return url.protocol === 'https:' && (url.hostname === 'whop.com' || url.hostname.endsWith('.whop.com')) ? url.href : null;
  } catch { return null; }
})();

export const isProUpsellVisit = (pathname: string) => ['/settings', '/dashboard', '/wallet', '/profile', '/stats', '/history'].includes(pathname.replace(/\/$/, ''));

export const proBenefits = (role: 'worker' | 'client') => role === 'worker'
  ? !WORKER_PRO_ENABLED ? [] : ['See and book every high-value project ($400 and above)', 'More filters and sorting: keyword search, deadline filter and sort by pay']
  : PLAN_OUTLINE.find(p => p.key === 'client-pro')?.features.filter(f => !f.soon).map(f => f.text) ?? [];