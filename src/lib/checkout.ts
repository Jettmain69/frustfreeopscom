import { supabase } from '@/integrations/supabase/client';
import { serverReason } from './function-error';

/** Amount a client owes before a task opens: approved price plus the stored platform fee, in cents-rounded USD. */
export const taskAmountOwed = (approvedPrice: number | null, platformFee: number | null) =>
  Math.round(((approvedPrice ?? 0) + (platformFee ?? 0)) * 100) / 100;

/** Whop one-time checkout at the budget both parties confirmed for a scheduled task. */
export async function startDynamicCheckout(taskId: string) {
  const { data, error } = await supabase.functions.invoke<{ purchase_url?: string; error?: string }>('create-dynamic-checkout', { body: { task_id: taskId, app_origin: window.location.origin } });
  if (error || !data?.purchase_url) throw new Error(data?.error ?? await serverReason(error) ?? 'Checkout is not available right now.');
  return data.purchase_url;
}

/** Creates a Whop checkout tagged with the task or payment setup; returns the checkout URL. */
export async function startWhopCheckout(input: { kind: 'task'; taskId: string } | { kind: 'task_post'; postId: string } | { kind: 'payment_method' }) {
  const body = input.kind === 'task'
    ? { kind: 'task', task_id: input.taskId, app_origin: window.location.origin }
    : input.kind === 'task_post'
      ? { kind: 'task_post', post_id: input.postId, app_origin: window.location.origin }
      : { kind: input.kind, app_origin: window.location.origin };
  const { data, error } = await supabase.functions.invoke<{ url?: string; error?: string }>('whop-checkout', { body });
  if (error || !data?.url) throw new Error(data?.error ?? await serverReason(error) ?? 'Checkout is not available right now.');
  return data.url;
}

/** Approves the reported hours of an hourly task and charges the client's saved card; `url` is set when the client must pay on Whop's page instead. */
export async function startHourlyCharge(taskId: string, paymentId?: string) {
  const { data, error } = await supabase.functions.invoke<{ state?: 'paid' | 'processing' | 'checkout' | 'client_action'; url?: string; error?: string }>('charge-hourly-task', { body: { task_id: taskId, payment_id: paymentId, app_origin: window.location.origin } });
  if (error || !data?.state) throw new Error(data?.error ?? await serverReason(error) ?? 'The payment could not be started right now.');
  return { state: data.state, url: data.url };
}
