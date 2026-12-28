import { PLAN_OUTLINE, WORKER_PRO_ENABLED } from './plans';

export const isProUpsellVisit = (pathname: string) => ['/settings', '/dashboard', '/wallet', '/profile', '/stats', '/history'].includes(pathname.replace(/\/$/, ''));

export const proBenefits = (role: 'worker' | 'client') => role === 'worker'
  ? !WORKER_PRO_ENABLED ? [] : ['See and book every high-value project ($400 and above)', 'More filters and sorting: keyword search, deadline filter and sort by pay']
  : PLAN_OUTLINE.find(p => p.key === 'client-pro')?.features.filter(f => !f.soon).map(f => f.text) ?? [];