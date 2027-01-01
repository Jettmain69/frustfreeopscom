import type { Tables } from '@/integrations/supabase/types';
export type PlanConfig = { high_value_threshold: number };
export type WorkerFeed = { tasks: Tables<'tasks'>[]; hidden_high_value_count: number; config: PlanConfig };
export type ClientUsage = { plan: 'free' | 'pro'; active_count: number; config: PlanConfig };
/** Regular Client Pro subscription; promotional discounts require a checkout coupon. */
export const PRO_SUBSCRIPTION = { amountUsd: 97, interval: 'month' } as const;
const usd = (n: number) => `$${n}`;
export const PRO_PRICE_LABEL = `${usd(PRO_SUBSCRIPTION.amountUsd)}/mo`;
export const isHighValue = (approvedPrice: number | null, config: PlanConfig) => approvedPrice !== null && approvedPrice > config.high_value_threshold;
/** Worker Pro is paused: every worker gets the full task board. Set to true (and worker_pro_required() in the database) to bring the paywall back. */
export const WORKER_PRO_ENABLED: boolean = false;
/** Whether a worker gets $400+ projects and the extra search, filter and sort tools. */
export const workerHasFullAccess = (plan: string | null | undefined) => !WORKER_PRO_ENABLED || plan === 'pro';


export type PlanFeature = { text: string; soon?: boolean };
export type PlanOutlineItem = { key: 'client-free' | 'client-pro' | 'worker-free' | 'worker-pro' | 'managed-hiring'; audience: 'Clients' | 'Professionals' | 'Add-on'; name: string; price: string; locked: boolean; features: PlanFeature[] };
export type PlanComparisonRow = { feature: string; detail?: string; free: boolean; soon?: boolean };
/** Client Free vs Client Pro, row by row. Every row is in Pro; `free` rows are also in Free. `soon` rows are not available yet. */
export const CLIENT_PLAN_COMPARISON: PlanComparisonRow[] = [
  { feature: 'Unlimited task postings', free: true },
  { feature: 'Access to standard professionals', free: true },
  { feature: 'Secure payments and transactions', free: true },
  { feature: 'Project tracking and management', free: true },
  { feature: 'Reviews, ratings and dispute support', free: true },
  { feature: 'Task Templates', detail: 'Save reusable task templates and use them when posting similar work.', free: false },
  { feature: 'Recurring Tasks', detail: 'Create recurring schedules and prepare task drafts for upcoming work.', free: false },
  { feature: 'Spending Insights', detail: 'Track your spending, filter transactions and download a report.', free: false },
  { feature: 'Preferred Professionals', detail: 'Save professionals, add private notes and start a task with a preferred professional.', free: false },
  { feature: 'Quotations', detail: 'Request quotations, compare professional responses and accept a quote before paying to start the task.', free: false },
];
/** The one description of every plan. `locked` plans are previews only: nothing can be bought or used. `soon` features are not available yet. */
export const PLAN_OUTLINE: PlanOutlineItem[] = [
  { key: 'client-free', audience: 'Clients', name: 'Client Free', price: 'Free', locked: false, features: CLIENT_PLAN_COMPARISON.filter(row => row.free).map(row => ({ text: row.feature })) },
  { key: 'client-pro', audience: 'Clients', name: 'Client Pro', price: PRO_PRICE_LABEL, locked: false, features: [
    { text: 'Everything in Client Free' },
    ...CLIENT_PLAN_COMPARISON.filter(row => !row.free).map(row => ({ text: row.feature, soon: row.soon })),
  ] },
  { key: 'worker-free', audience: 'Professionals', name: 'Professional Free', price: 'Free', locked: false, features: [
    { text: 'Full professional profile with skill tags' },
    { text: 'Apply to every open task' },
    { text: 'Search, deadline filter and sorting' },
    { text: 'Earn ratings and get invited by Pro clients' },
    { text: 'Projects of any budget' },
  ] },
  { key: 'worker-pro', audience: 'Professionals', name: 'Professional Pro', price: 'Coming later', locked: true, features: [
    { text: 'Instant alerts' }, { text: 'Saved searches' }, { text: 'Application insights' },
  ] },
  { key: 'managed-hiring', audience: 'Add-on', name: 'Managed Hiring', price: 'Paid add-on, coming later', locked: true, features: [
    { text: 'Our team personally sources and shortlists professionals for your brief' }, { text: 'Flat fee per brief' },
  ] },
];
