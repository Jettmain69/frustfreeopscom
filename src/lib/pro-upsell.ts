const checkout = (import.meta.env.VITE_WHOP_PRO_CHECKOUT_URL as string | undefined) ?? 'https://whop.com/checkout/plan_0XUYcxQ53LdKT';
export const PRO_CHECKOUT_URL = (() => {
  if (!checkout) return null;
  try {
    const url = new URL(checkout);
    return url.protocol === 'https:' && (url.hostname === 'whop.com' || url.hostname.endsWith('.whop.com')) ? url.href : null;
  } catch { return null; }
})();

export const isProUpsellVisit = (pathname: string) => ['/settings', '/dashboard', '/wallet', '/profile', '/stats', '/history'].includes(pathname.replace(/\/$/, ''));

export const proBenefits = (role: 'worker' | 'client') => role === 'worker'
  ? [] // Free limits are gone, so Pro currently adds nothing for workers and is not offered to them.
  : ['Pick your own worker from rated workers', 'Assign directly, without negotiation'];