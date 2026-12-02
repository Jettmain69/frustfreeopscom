import type { Tables } from '@/integrations/supabase/types';
export type PlanConfig = { high_value_threshold: number };
export type WorkerFeed = { tasks: Tables<'tasks'>[]; hidden_high_value_count: number; config: PlanConfig };
export type ClientUsage = { plan: 'free' | 'pro'; active_count: number; config: PlanConfig };
/** Client Pro price: an introductory monthly amount for the first months, then the regular monthly amount. */
export const PRO_SUBSCRIPTION = { amountUsd: 97, interval: 'month', introAmountUsd: 49, introMonths: 3 } as const;
const usd = (n: number) => `$${n}`;
export const PRO_PRICE_LABEL = `${usd(PRO_SUBSCRIPTION.introAmountUsd)}/mo for ${PRO_SUBSCRIPTION.introMonths} months, then ${usd(PRO_SUBSCRIPTION.amountUsd)}/mo`;
export const isHighValue = (approvedPrice: number | null, config: PlanConfig) => approvedPrice !== null && approvedPrice > config.high_value_threshold;
/** Worker Pro is paused: every worker gets the full task board. Set to true (and worker_pro_required() in the database) to bring the paywall back. */
export const WORKER_PRO_ENABLED: boolean = false;
/** Whether a worker gets $400+ projects and the extra search, filter and sort tools. */
export const workerHasFullAccess = (plan: string | null | undefined) => !WORKER_PRO_ENABLED || plan === 'pro';


export type PlanFeature = { text: string; soon?: boolean };
export type PlanOutlineItem = { key: 'client-free' | 'client-pro' | 'worker-free' | 'worker-pro' | 'managed-hiring'; audience: 'Clients' | 'Workers' | 'Add-on'; name: string; price: string; locked: boolean; features: PlanFeature[] };
/** The one description of every plan. `locked` plans are previews only: nothing can be bought or used. `soon` features are not available yet. */
export const PLAN_OUTLINE: PlanOutlineItem[] = [
  { key: 'client-free', audience: 'Clients', name: 'Client Free', price: 'Free', locked: false, features: [
    { text: 'Post unlimited tasks' },
    { text: 'Workers apply with "I\'m Interested"' },
    { text: 'See your worker\'s profile and ratings' },
    { text: 'Save favourite workers', soon: true },
  ] },
  { key: 'client-pro', audience: 'Clients', name: 'Client Pro', price: PRO_PRICE_LABEL, locked: false, features: [
    { text: 'Browse the rated worker directory' },
    { text: 'Invite and assign a worker directly' },
    { text: 'Accept or decline interested workers yourself' },
    { text: 'Unlimited task posts' },
    { text: '"Recommended for this task" matches', soon: true },
    { text: 'One-click rehire with your previous brief', soon: true },
  ] },
  { key: 'worker-free', audience: 'Workers', name: 'Worker Free', price: 'Free', locked: false, features: [
    { text: 'Full professional profile with skill tags' },
    { text: 'Apply to every open task' },
    { text: 'Search, deadline filter and sorting' },
    { text: 'Earn ratings and get invited by Pro clients' },
    { text: 'Projects of $400 and above', soon: true },
  ] },
  { key: 'worker-pro', audience: 'Workers', name: 'Worker Pro', price: 'Coming later', locked: true, features: [
    { text: 'Instant alerts' }, { text: 'Saved searches' }, { text: 'Application insights' },
  ] },
  { key: 'managed-hiring', audience: 'Add-on', name: 'Managed Hiring', price: 'Paid add-on, coming later', locked: true, features: [
    { text: 'Our team personally sources and shortlists workers for your brief' }, { text: 'Flat fee per brief' },
  ] },
];
