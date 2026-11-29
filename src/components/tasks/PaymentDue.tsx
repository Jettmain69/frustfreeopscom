import { useState } from 'react';
import { CreditCard } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { TaskStatusBadge } from '@/components/tasks/TaskStatusBadge';
import { money } from "@/lib/currency";
import { startDynamicCheckout, startWhopCheckout, taskAmountOwed } from '@/lib/checkout';
import { toast } from '@/hooks/use-toast';
import type { Tables } from '@/integrations/supabase/types';

export function PaymentDue({ tasks }: { tasks: Tables<'tasks'>[] }) {
  const [busy, setBusy] = useState<string | null>(null);
  const due = tasks.filter(t => t.status === 'payment_due');
  if (!due.length) return null;
  const pay = async (t: Tables<'tasks'>) => {
    setBusy(t.id);
    // Scheduled tasks are priced by both parties after a call (no admin pricing review) and use a dynamic checkout.
    try { window.location.assign(t.pricing_reviewed_at ? await startWhopCheckout({ kind: 'task', taskId: t.id }) : await startDynamicCheckout(t.id)); }
    catch (e) { toast({ title: 'Payment unavailable', description: e instanceof Error ? e.message : 'Try again later.', variant: 'destructive' }); setBusy(null); }
  };
  return <section className="mt-8" aria-labelledby="payment-due-heading">
    <h2 id="payment-due-heading" className="text-xl font-semibold">Payment Due</h2>
    <p className="mt-1 text-sm text-muted-foreground">Your task goes live for workers once payment is confirmed.</p>
    <div className="mt-4 grid gap-3">{due.map(t => <article key={t.id} className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-border bg-card p-4">
      <div className="min-w-0"><p className="break-words font-medium">{t.title}</p><div className="mt-1 flex flex-wrap items-center gap-2 text-sm text-muted-foreground"><TaskStatusBadge status={t.status} /><span className="tabular-nums">{money(t.approved_price ?? 0)} + {money(t.platform_fee ?? 0)} fee{Number(t.protection_fee) > 0 ? ` + ${money(t.protection_fee ?? 0)} protection` : ''}</span></div></div>
      <div className="flex items-center gap-3"><p className="text-lg font-semibold tabular-nums">{money(taskAmountOwed(t.approved_price, t.platform_fee, t.protection_fee))}</p><Button disabled={busy !== null} onClick={() => void pay(t)}><CreditCard />{busy === t.id ? 'Opening…' : 'Pay Now'}</Button></div>
    </article>)}</div>
  </section>;
}
