import type { Tables } from '@/integrations/supabase/types';
export type PlanConfig = { high_value_threshold: number };
export type WorkerFeed = { tasks: Tables<'tasks'>[]; hidden_high_value_count: number; config: PlanConfig };
export type ClientUsage = { plan: 'free' | 'pro'; active_count: number; config: PlanConfig };
export const PRO_SUBSCRIPTION = { amountUsd: 97, interval: 'month' } as const;
export const isHighValue = (approvedPrice: number | null, config: PlanConfig) => approvedPrice !== null && approvedPrice > config.high_value_threshold;
/** Worker Pro is paused: every worker gets the full task board. Set to true (and worker_pro_required() in the database) to bring the paywall back. */
export const WORKER_PRO_ENABLED: boolean = false;
/** Whether a worker gets $400+ projects and the extra search, filter and sort tools. */
export const workerHasFullAccess = (plan: string | null | undefined) => !WORKER_PRO_ENABLED || plan === 'pro';
