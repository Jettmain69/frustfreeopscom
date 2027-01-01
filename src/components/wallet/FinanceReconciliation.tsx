import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { FunctionsHttpError } from '@supabase/supabase-js';
import { RefreshCw, SearchCheck } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Textarea } from '@/components/ui/textarea';
import { toast } from '@/hooks/use-toast';
import { money } from '@/lib/currency';
import { timestamp } from '@/lib/disputes';
import { RECONCILE_ACTIONS, RECONCILE_REASON_MIN, payoutStatusLabel, reconcileActions, type ReconcileAction } from '@/lib/payouts';

type Entry = { entry_type: string; from_status: string | null; to_status: string; wallet_delta: number; provider_reference: string | null; reason: string | null; by: string | null; created_at: string };
type Row = {
  id: string; worker_id: string; worker_name: string; worker_email: string; amount: number; currency: string; status: string; provider_status: string | null;
  whop_transfer_id: string | null; whop_payout_id: string | null; recovery_transfer_id: string | null; failure_reason: string | null; reconciliation_reason: string | null;
  requested_at: string; updated_at: string; wallet_restored_at: string | null; resolved_at: string | null; resolution_note: string | null;
  reservation_status: 'reserved' | 'released' | 'paid_out'; needs_reconciliation: boolean; history: Entry[];
};
type Result = { open: number; reserved: number; total: number; requests: Row[] };
const RESERVATION = { reserved: 'Reserved (not in wallet)', released: 'Returned to wallet', paid_out: 'Paid out' };
const ENTRY: Record<string, string> = { reserve: 'Amount reserved', transition: 'Status changed', wallet_restore: 'Returned to wallet', flag: 'Flagged for review', manual_adjustment: 'Finance decision' };

/** What finance staff must do with a withdrawal; the server decides which ones appear here. */
function requirement(r: Row) {
  if (!r.needs_reconciliation) return 'Nothing needed';
  if (r.reconciliation_reason) return r.reconciliation_reason;
  if (r.status === 'pending') return 'Started more than 10 minutes ago and never confirmed. Check with Whop.';
  if (r.status === 'processing') return 'Processing for more than 7 days. Check with Whop.';
  return 'Needs review';
}

// Finance staff and super-admins only: the database refuses everyone else, this screen just does not offer it.
export function FinanceReconciliation() {
  const [params, setParams] = useSearchParams();
  const all = params.get('show') === 'all';
  const page = Math.max(0, Number(params.get('page')) || 0);
  const set = (key: string, value: string | null) => setParams(prev => { const next = new URLSearchParams(prev); if (value === null) next.delete(key); else next.set(key, value); if (key !== 'page') next.delete('page'); return next; }, { replace: true });
  const client = useQueryClient();
  const [settling, setSettling] = useState<Row | null>(null);
  const [action, setAction] = useState<ReconcileAction | ''>('');
  const [reason, setReason] = useState('');
  const [finding, setFinding] = useState<Record<string, string>>({});

  const list = useQuery({
    queryKey: ['payout-reconciliation', all, page],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('admin_payout_reconciliation', { _page: page, _open: !all });
      if (error) throw error;
      return data as unknown as Result;
    },
  });
  const refresh = () => client.invalidateQueries({ queryKey: ['payout-reconciliation'] });
  const check = useMutation({
    mutationFn: async (id: string) => {
      const { data, error } = await supabase.functions.invoke('reconcile-withdrawal', { body: { id } });
      if (error) { const body = error instanceof FunctionsHttpError ? await error.context.json().catch(() => null) : null; throw new Error(typeof body?.error === 'string' ? body.error : 'Whop could not be checked. Nothing was changed.'); }
      return { id, finding: String((data as { finding?: string } | null)?.finding ?? 'Checked.') };
    },
    onSuccess: r => { setFinding(f => ({ ...f, [r.id]: r.finding })); void refresh(); },
    onError: (e: Error) => toast({ variant: 'destructive', title: 'Check failed', description: e.message }),
  });
  const settle = useMutation({
    mutationFn: async () => {
      if (!settling || !action) throw new Error('Choose an outcome.');
      const { error } = await supabase.rpc('admin_reconcile_payout', { _id: settling.id, _action: action, _reason: reason.trim() });
      if (error) throw new Error(error.message);
    },
    onSuccess: () => { toast({ title: 'Decision recorded' }); setSettling(null); void refresh(); },
    onError: (e: Error) => toast({ variant: 'destructive', title: 'Not saved', description: e.message }),
  });
  const open = (r: Row) => { setSettling(r); setAction(''); setReason(''); };
  const data = list.data;
  const field = (label: string, value: React.ReactNode, mono = false) => <div className="min-w-0"><dt className="text-xs text-muted-foreground">{label}</dt><dd className={`mt-0.5 break-all text-sm ${mono ? 'font-mono text-xs' : ''}`}>{value ?? '—'}</dd></div>;

  return <section className="space-y-5 pt-5">
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div><h2 className="text-xl font-semibold">Financial reconciliation</h2><p className="mt-1 max-w-2xl text-sm text-muted-foreground">Withdrawals whose outcome Whop has not confirmed. The amount stays out of the professional's wallet until you settle it, and every decision is recorded with your reason.</p></div>
      <div className="flex items-center gap-2">
        <Button variant={all ? 'outline' : 'default'} size="sm" onClick={() => set('show', null)}>Needs attention</Button>
        <Button variant={all ? 'default' : 'outline'} size="sm" onClick={() => set('show', 'all')}>All withdrawals</Button>
        <Button size="icon" variant="outline" aria-label="Refresh reconciliation" title="Refresh reconciliation" onClick={() => void refresh()}><RefreshCw className="h-4 w-4" /></Button>
      </div>
    </div>
    <dl className="grid gap-6 border-y border-border py-6 sm:grid-cols-2">
      <div><dt className="text-sm text-muted-foreground">Needs attention</dt><dd className="mt-2 text-4xl font-semibold tabular-nums">{data?.open ?? '—'}</dd></div>
      <div><dt className="text-sm text-muted-foreground">Reserved, not yet paid or returned</dt><dd className="mt-2 text-4xl font-semibold tabular-nums">{data ? money(data.reserved) : '—'}</dd></div>
    </dl>
    {list.isError && <p role="alert" className="text-sm text-destructive">Reconciliation could not be loaded. <Button variant="outline" size="sm" onClick={() => void list.refetch()}>Retry</Button></p>}
    {list.isLoading ? <p role="status">Loading reconciliation…</p> : data && <div className="grid gap-4">
      {!data.requests.length && <p className="py-6 text-muted-foreground">{all ? 'No withdrawals yet.' : 'Nothing needs attention.'}</p>}
      {data.requests.map(r => <article key={r.id} className="min-w-0 rounded-lg border border-border bg-card p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0"><h3 className="break-words font-semibold">{r.worker_name}</h3><p className="break-all text-sm text-muted-foreground">{r.worker_email}</p></div>
          <div className="flex flex-col items-end gap-2"><span className="text-xl font-semibold tabular-nums">{money(r.amount)} <span className="text-sm font-normal uppercase text-muted-foreground">{r.currency}</span></span><Badge variant={r.needs_reconciliation ? 'destructive' : 'outline'}>{payoutStatusLabel(r.status)}</Badge></div>
        </div>
        <dl className="mt-4 grid gap-x-6 gap-y-3 sm:grid-cols-2 xl:grid-cols-3">
          {field('Withdrawal reference', r.id, true)}
          {field('Professional reference', r.worker_id, true)}
          {field('Reservation', RESERVATION[r.reservation_status])}
          {field('Internal status', payoutStatusLabel(r.status))}
          {field('Whop status', r.provider_status?.replace(':', ' · ').replace(/_/g, ' '))}
          {field('Last update', timestamp(r.updated_at))}
          {field('Whop transfer ID', r.whop_transfer_id, true)}
          {field('Whop payout ID', r.whop_payout_id, true)}
          {field('Recovery ID', r.recovery_transfer_id, true)}
          {field('Failure reason', r.failure_reason)}
          {field('What is needed', requirement(r))}
          {field('Requested', timestamp(r.requested_at))}
        </dl>
        {r.resolution_note && <p className="mt-3 text-sm text-muted-foreground">Last decision{r.resolved_at ? ` (${timestamp(r.resolved_at)})` : ''}: {r.resolution_note}</p>}
        {finding[r.id] && <p role="status" className="mt-3 rounded-md border border-border bg-muted/40 p-3 text-sm">{finding[r.id]}</p>}
        <div className="mt-4 flex flex-wrap gap-2">
          <Button variant="outline" size="sm" disabled={check.isPending} onClick={() => check.mutate(r.id)}><SearchCheck />{check.isPending && check.variables === r.id ? 'Checking…' : 'Check with Whop'}</Button>
          {r.needs_reconciliation && <Button size="sm" onClick={() => open(r)}>Settle…</Button>}
        </div>
        <details className="mt-4 text-sm"><summary className="cursor-pointer text-muted-foreground">Ledger ({r.history.length})</summary>
          <ol className="mt-3 space-y-2 border-l border-border pl-4">{r.history.map((h, i) => <li key={i}><span className="font-medium">{ENTRY[h.entry_type] ?? h.entry_type}</span>{h.from_status !== h.to_status && <> · {h.from_status ? `${payoutStatusLabel(h.from_status)} → ` : ''}{payoutStatusLabel(h.to_status)}</>}{Number(h.wallet_delta) !== 0 && <> · wallet {Number(h.wallet_delta) > 0 ? '+' : '−'}{money(Math.abs(Number(h.wallet_delta)))}</>}<span className="block text-xs text-muted-foreground">{timestamp(h.created_at)}{h.by ? ` · ${h.by}` : ''}{h.provider_reference ? ` · ${h.provider_reference}` : ''}</span>{h.reason && <span className="block text-xs text-muted-foreground">{h.reason}</span>}</li>)}</ol>
        </details>
      </article>)}
    </div>}
    {(data?.total ?? 0) > 25 && <div className="flex items-center justify-between"><Button variant="outline" disabled={page === 0} onClick={() => set('page', String(page - 1))}>Previous</Button><span>Page {page + 1}</span><Button variant="outline" disabled={(page + 1) * 25 >= (data?.total ?? 0)} onClick={() => set('page', String(page + 1))}>Next</Button></div>}

    <Dialog open={settling !== null} onOpenChange={o => { if (!o) setSettling(null); }}>
      <DialogContent>
        <DialogHeader><DialogTitle>Settle withdrawal</DialogTitle><DialogDescription>{settling ? `${money(settling.amount)} for ${settling.worker_name}. This cannot be undone.` : ''}</DialogDescription></DialogHeader>
        {settling && <form className="space-y-5" onSubmit={e => { e.preventDefault(); settle.mutate(); }}>
          <RadioGroup value={action} onValueChange={v => setAction(v as ReconcileAction)} className="grid gap-3">
            {reconcileActions(settling).map(a => <Label key={a} htmlFor={`settle-${a}`} className="flex cursor-pointer items-start gap-3 rounded-lg border border-border p-3 leading-5"><RadioGroupItem id={`settle-${a}`} value={a} className="mt-0.5" /><span><span className="block text-sm font-medium">{RECONCILE_ACTIONS[a].label}</span><span className="mt-1 block text-xs font-normal text-muted-foreground">{RECONCILE_ACTIONS[a].help}</span></span></Label>)}
          </RadioGroup>
          <div className="space-y-2"><Label htmlFor="settle-reason">Reason (kept permanently)</Label><Textarea id="settle-reason" required minLength={RECONCILE_REASON_MIN} maxLength={1000} value={reason} onChange={e => setReason(e.target.value)} placeholder="What you checked on Whop and why this is the right outcome" /></div>
          <DialogFooter><Button type="button" variant="outline" onClick={() => setSettling(null)}>Cancel</Button><Button type="submit" disabled={!action || reason.trim().length < RECONCILE_REASON_MIN || settle.isPending}>{settle.isPending ? 'Saving…' : 'Record decision'}</Button></DialogFooter>
        </form>}
      </DialogContent>
    </Dialog>
  </section>;
}
