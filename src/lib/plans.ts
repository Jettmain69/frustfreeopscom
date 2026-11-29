import type { Tables } from '@/integrations/supabase/types';
export type PlanConfig = { high_value_threshold: number; worker_monthly_limit: number; client_monthly_limit: number };
export type WorkerFeed = { tasks: Tables<'tasks'>[]; hidden_high_value_count: number; config: PlanConfig };
export type ClientUsage = { plan: 'free' | 'pro'; active_count: number; config: PlanConfig };
export const PRO_SUBSCRIPTION = { amountUsd: 97, interval: 'month' } as const;
export const isHighValue = (approvedPrice: number | null, config: PlanConfig) => approvedPrice !== null && approvedPrice > config.high_value_threshold;
export const canPostOnPlan = (usage: ClientUsage | null) => Boolean(usage && (usage.plan === 'pro' || usage.active_count < usage.config.client_monthly_limit));