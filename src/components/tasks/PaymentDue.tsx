import { useState } from 'react';
import { Ban, CreditCard } from 'lucide-react';
import { Checkbox } from '@/components/ui/checkbox';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { TaskStatusBadge } from '@/components/tasks/TaskStatusBadge';
import { money } from "@/lib/currency";
import { startDynamicCheckout, startWhopCheckout, taskAmountOwed } from '@/lib/checkout';
import { toast } from '@/hooks/use-toast';
import { useHighValueEnabled } from '@/hooks/use-feature-flags';
import { pricingTier } from '@/lib/task-lifecycle';
import { HighValueComingSoon } from '@/components/tasks/ComingSoon';
import type { Tables } from '@/integrations/supabase/types';

export function PaymentDue({ tasks, onChanged }: { tasks: Tables<'tasks'>[]; onChanged?: () => void }) {
  const highValueEnabled = useHighValueEnabled();
  const [busy, setBusy] = useState<string | null>(null);
  // Standard tasks have one fixed price under $400; scheduled projects are priced after a call and use a dynamic checkout.
  const standard = (t: Tables<'tasks'>) => t.status !== 'price_finalized' && t.max_price !== null && pricingTier(t.max_price) === 'standard';
  const paused = (t: Tables<'tasks'>) => !highValueEnabled && !standard(t);
  // Standard tasks are live as soon as they are posted, so an unpaid live task is listed here too.
  const due = tasks.filter(t => t.status === 'payment_due' || t.status === 'price_finalized' || (t.status === 'open' && t.paid_at === null && t.approved_price !== null && !t.locked_by));
  if (!due.length) return null;
  const pay = async (t: Tables<'tasks'>) => {
    setBusy(t.id);
    try { window.location.assign(standard(t) ? await startWhopCheckout({ kind: 'task', taskId: t.id }) : await startDynamicCheckout(t.id)); }
    catch (e) { toast({ title: 'Payment unavailable', description: e instanceof Error ? e.message : 'Try again later.', variant: 'destructive' }); setBusy(null); }
  };
  const protect = async (t: Tables<'tasks'>, on: boolean) => {
    setBusy(t.id);
    const { error } = await supabase.rpc('set_task_protection', { _task_id: t.id, _protect: on });
    setBusy(null);
    if (error) toast({ title: 'Could not update protection', description: error.message, variant: 'destructive' }); else onChanged?.();
  };
  const cancel = async (t: Tables<'tasks'>) => {
    if (!window.confirm(`Cancel this task? A 5% service fee (${money(Math.round(Number(t.finalized_price ?? t.approved_price ?? 0) * 5) / 100)}) will be charged to your payment method on file.`)) return;
    setBusy(t.id);
    const { error } = await supabase.rpc('client_cancel_finalized_task', { _task_id: t.id });
    setBusy(null);
    if (error) toast({ title: 'Task could not be cancelled', description: error.message, variant: 'destructive' }); else { toast({ title: 'Task cancelled', description: 'The 5% service fee was recorded and the worker was notified.' }); onChanged?.(); }
  };
  return <section className="mt-8" aria-labelledby="payment-due-heading">
    <h2 id="payment-due-heading" className="text-xl font-semibold">Payment Due</h2>
    <p className="mt-1 text-sm text-muted-foreground">Your task is already live for workers. Pay now or when you accept a worker — work starts once payment is confirmed.</p>
    <div className="mt-4 grid gap-3">{due.map(t => <article key={t.id} className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-border bg-card p-4">
      <div className="min-w-0"><p className="break-words font-medium">{t.title}</p><div className="mt-1 flex flex-wrap items-center gap-2 text-sm text-muted-foreground"><TaskStatusBadge status={t.status} /><span className="tabular-nums">{money(t.approved_price ?? 0)} + {money(t.platform_fee ?? 0)} fee{Number(t.protection_fee) > 0 ? ` + ${money(t.protection_fee ?? 0)} protection` : ''}</span></div></div>
      <div className="flex items-center gap-3"><p className="text-lg font-semibold tabular-nums">{money(taskAmountOwed(t.approved_price, t.platform_fee, t.protection_fee))}</p>{!paused(t) && <Button disabled={busy !== null} onClick={() => void pay(t)}><CreditCard />{busy === t.id ? 'Opening…' : 'Pay Now'}</Button>}</div>
      {paused(t) && <HighValueComingSoon className="w-full" />}
      {t.status === 'price_finalized' && <div className="w-full space-y-3 border-t border-border pt-3">
        {!paused(t) && <label className="flex items-start gap-3 text-sm"><Checkbox checked={t.project_protection} disabled={busy !== null} onCheckedChange={v => void protect(t, v === true)} aria-label="Add Project Protection (+3%)" /><span><span className="font-medium">Add Project Protection (+3%)</span>{t.project_protection && <span className="block text-muted-foreground">Allows full task price refund after lock (3% fee is non-refundable).</span>}</span></label>}
        {!paused(t) && !t.project_protection && <p className="rounded-md bg-amber-50 p-3 text-sm text-amber-900">Cancelling after price is finalized without protection incurs a 5% fee charged to your payment method on file.</p>}
        <Button variant="ghost" size="sm" disabled={busy !== null} onClick={() => void cancel(t)}><Ban />Cancel Task</Button>
      </div>}
    </article>)}</div>
  </section>;
}
