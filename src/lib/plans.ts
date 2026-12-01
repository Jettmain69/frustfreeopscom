import type { Tables } from '@/integrations/supabase/types';
export type PlanConfig = { high_value_threshold: number };
export type WorkerFeed = { tasks: Tables<'tasks'>[]; hidden_high_value_count: number; config: PlanConfig };
export type ClientUsage = { plan: 'free' | 'pro'; active_count: number; config: PlanConfig };
export const PRO_SUBSCRIPTION = { amountUsd: 97, interval: 'month' } as const;
export const isHighValue = (approvedPrice: number | null, config: PlanConfig) => approvedPrice !== null && approvedPrice > config.high_value_threshold;
/** Projects of $400 or more (scheduled-call projects) are shown to and bookable by Pro workers only; book_task_call enforces it. */
export const workerSeesHighValueProjects = (plan: string | null | undefined) => plan === 'pro';
