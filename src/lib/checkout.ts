import { supabase } from '@/integrations/supabase/client';

/** Amount a client owes before a task opens: approved price plus the stored platform fee, in cents-rounded USD. */
export const taskAmountOwed = (approvedPrice: number | null, platformFee: number | null, protectionFee: number | null = 0) =>
  Math.round(((approvedPrice ?? 0) + (platformFee ?? 0) + (protectionFee ?? 0)) * 100) / 100;

/** Whop one-time checkout at the budget both parties confirmed for a scheduled task. */
export async function startDynamicCheckout(taskId: string) {
  const { data, error } = await supabase.functions.invoke<{ purchase_url?: string; error?: string }>('create-dynamic-checkout', { body: { task_id: taskId, app_origin: window.location.origin } });
  if (error || !data?.purchase_url) throw new Error(data?.error ?? 'Checkout is not available right now.');
  return data.purchase_url;
}

/** Creates a Whop checkout tagged with the task or the user's Pro upgrade; returns the checkout URL. */
export async function startWhopCheckout(input: { kind: 'task'; taskId: string } | { kind: 'task_post'; postId: string } | { kind: 'pro' } | { kind: 'payment_method' }) {
  const body = input.kind === 'task'
    ? { kind: 'task', task_id: input.taskId, app_origin: window.location.origin }
    : input.kind === 'task_post'
      ? { kind: 'task_post', post_id: input.postId, app_origin: window.location.origin }
      : { kind: input.kind, app_origin: window.location.origin };
  const { data, error } = await supabase.functions.invoke<{ url?: string; error?: string }>('whop-checkout', { body });
  if (error || !data?.url) throw new Error(data?.error ?? 'Checkout is not available right now.');
  return data.url;
}
