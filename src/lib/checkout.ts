import { supabase } from '@/integrations/supabase/client';

/** Amount a client owes before a task opens: approved price plus the stored platform fee, in cents-rounded USD. */
export const taskAmountOwed = (approvedPrice: number | null, platformFee: number | null) =>
  Math.round(((approvedPrice ?? 0) + (platformFee ?? 0)) * 100) / 100;

/** Creates a Whop checkout tagged with the task or the user's Pro upgrade; returns the checkout URL. */
export async function startWhopCheckout(input: { kind: 'task'; taskId: string } | { kind: 'pro' }) {
  const body = input.kind === 'task'
    ? { kind: 'task', task_id: input.taskId, app_origin: window.location.origin }
    : { kind: 'pro', app_origin: window.location.origin };
  const { data, error } = await supabase.functions.invoke<{ url?: string; error?: string }>('whop-checkout', { body });
  if (error || !data?.url) throw new Error(data?.error ?? 'Checkout is not available right now.');
  return data.url;
}
