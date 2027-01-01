import { useCallback, useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { CurrencyInput } from '@/components/ui/currency-input';
import { supabase } from '@/integrations/supabase/client';
import type { Tables } from '@/integrations/supabase/types';
import { money } from '@/lib/currency';
import { memberRoleLabel, professionalWording } from '@/lib/member-wording';
import { canDispute, isPostDelivery } from '@/lib/aftercare';
import { useLiveReload } from '@/hooks/use-live-updates';
import { useSearchParams } from 'react-router-dom';

type Task = Tables<'tasks'>;
type Charge = Tables<'task_extra_charges'>;

export function ExtraCharges({ task, userId, canPropose, onChanged }: { task: Task; userId: string; canPropose: boolean; onChanged?: () => void }) {
  const [charges, setCharges] = useState<Charge[]>([]);
  const [payments, setPayments] = useState<Tables<'task_extra_charge_payments'>[]>([]);
  const [params] = useSearchParams();
  const [amount, setAmount] = useState('');
  const [description, setDescription] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    const [chargesResult, paymentsResult] = await Promise.all([
      supabase.from('task_extra_charges').select('*').eq('task_id', task.id).order('created_at', { ascending: false }),
      supabase.from('task_extra_charge_payments').select('*').eq('task_id', task.id),
    ]);
    if (chargesResult.error || paymentsResult.error) { setError('Extra charges could not be loaded. Try again.'); return; }
    setCharges(chargesResult.data ?? []); setPayments(paymentsResult.data ?? []);
  }, [task.id]);
  useEffect(() => { void load(); }, [load]);
  useLiveReload(() => void load());
  const pending = charges.some(c => c.status === 'pending') || payments.some(p => !p.paid_at);
  const propose = async () => {
    setBusy(true); setError('');
    const { error: e } = await supabase.rpc('propose_extra_charge', { _task_id: task.id, _amount: Number(amount), _description: description });
    setBusy(false);
    if (e) { setError(e.message); return; }
    setAmount(''); setDescription(''); await load(); onChanged?.();
  };
  const decide = async (id: string, approve: boolean) => {
    setBusy(true); setError('');
    if (approve) {
      const result = await supabase.functions.invoke('whop-checkout', { body: { kind: 'extra_charge', charge_id: id, app_origin: window.location.origin } });
      let response = result.data as { url?: string; error?: string } | null;
      if (result.error && 'context' in result.error && result.error.context instanceof Response) response = await result.error.context.json().catch(() => null);
      if (!result.error && response?.url && /^https:\/\//.test(response.url)) { window.location.assign(response.url); return; }
      setError(response?.error ?? 'Payment could not be started. Try again to resume checkout.');
      setBusy(false); await load(); return;
    }
    const { error: e } = await supabase.rpc('decide_extra_charge', { _charge_id: id, _approve: approve });
    setBusy(false);
    if (e) setError(e.message); else { await load(); onChanged?.(); }
  };
  const isClient = userId === task.client_id;
  return <section className="space-y-3 rounded-md border border-border p-4">
    <h4 className="text-sm font-semibold">Extra charges</h4>
    {!charges.length && <p className="text-sm text-muted-foreground">No extra charges proposed.</p>}
    {params.get('extra_charge') && payments.some(p => p.charge_id === params.get('extra_charge')) && <p role="status" className="text-sm text-muted-foreground">{payments.find(p => p.charge_id === params.get('extra_charge'))?.paid_at ? 'Extra charge payment confirmed.' : 'Waiting for Whop to confirm the extra charge payment. If you did not complete checkout, you can resume it below.'}</p>}
    {charges.map(c => { const payment = payments.find(p => p.charge_id === c.id); return <div key={c.id} className="flex flex-wrap items-center gap-2 text-sm">
      <span className="font-semibold tabular-nums">{money(c.extra_charge_amount)}</span>
      <Badge variant={payment?.paid_at ? 'default' : 'outline'}>{c.status === 'pending' ? 'Awaiting client approval' : payment?.paid_at ? 'Paid' : payment ? 'Awaiting payment' : c.status === 'approved' ? 'Approved by client' : 'Declined'}</Badge>
      <span className="text-xs text-muted-foreground">by {memberRoleLabel(c.proposer_role)}</span>
      <p className="w-full whitespace-pre-wrap break-words text-muted-foreground">{c.description}</p>
      {payment && <p className="w-full text-xs text-muted-foreground">Extra work {money(payment.gross_amount)} · Client service fee {money(payment.client_fee)} · Total {money(payment.total_amount)}</p>}
      {isClient && c.status === 'pending' && <div className="flex gap-2"><Button size="sm" disabled={busy} onClick={() => void decide(c.id, true)}>Approve extra charge</Button><Button size="sm" variant="outline" disabled={busy} onClick={() => void decide(c.id, false)}>Decline</Button></div>}
      {isClient && payment && !payment.paid_at && <Button size="sm" disabled={busy} onClick={() => void decide(c.id, true)}>Complete payment</Button>}
    </div>; })}
    {canPropose && !pending && <div className="space-y-2 border-t border-border pt-3">
      <p className="text-xs text-muted-foreground">The client must approve and complete payment before additional work starts.</p>
      <Label htmlFor={`extra-${task.id}`}>Extra charge amount</Label>
      <CurrencyInput id={`extra-${task.id}`} min="0.01" step="0.01" value={amount} onChange={e => setAmount(e.target.value)} />
      <Label htmlFor={`extra-desc-${task.id}`}>What the additional work covers</Label>
      <Textarea id={`extra-desc-${task.id}`} maxLength={2000} value={description} onChange={e => setDescription(e.target.value)} />
      <Button size="sm" disabled={busy || !Number(amount) || !description.trim()} onClick={() => void propose()}>Propose extra charge</Button>
    </div>}
    {pending && !isClient && <p className="text-xs text-muted-foreground">Wait for client approval and confirmed payment before starting the additional work.</p>}
    {error && <p role="alert" className="text-sm text-destructive">{professionalWording(error)}</p>}
  </section>;
}

export function TaskAftercare({ taskId, userId, onChanged }: { taskId: string; userId: string; onChanged?: () => void }) {
  const [task, setTask] = useState<Task | null>(null);
  const [note, setNote] = useState('');
  const [mode, setMode] = useState<'dispute' | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    const { data } = await supabase.from('tasks').select('*').eq('id', taskId).maybeSingle();
    setTask(data);
  }, [taskId]);
  useEffect(() => { void load(); }, [load]);
  useLiveReload(() => void load());
  if (!task) return null;
  const isClient = userId === task.client_id;
  const isWorker = userId === task.locked_by;
  const run = async (fn: () => PromiseLike<{ error: { message: string } | null }>) => {
    setBusy(true); setError('');
    const { error: e } = await fn();
    setBusy(false);
    if (e) { setError(e.message); return; }
    setMode(null); setNote(''); await load(); onChanged?.();
  };
  const preApproval = task.status === 'locked' || task.status === 'submitted';
  // Work the client sent back (revision or rejection): extra charges can be agreed before the worker continues.
  const sentBack = task.status === 'locked' && !!task.revision_note;
  const now = Date.now();
  return <div className="space-y-3">
    {isPostDelivery(task, now) && <p className="rounded-md border border-primary/40 bg-primary/10 p-3 text-sm font-medium">Post-delivery collaboration (extra charges may apply)</p>}
    {preApproval && task.worker_revision_proposal && <div className="rounded-md border border-border p-3 text-sm">
      <p className="font-semibold">Professional proposes changes</p>
      <p className="mt-1 whitespace-pre-wrap break-words">{task.worker_revision_proposal}</p>
      {isClient && <div className="mt-2 flex gap-2"><Button size="sm" disabled={busy} onClick={() => void run(() => supabase.rpc('decide_revision_round', { _task_id: task.id, _accept: true }))}>Accept revision round</Button><Button size="sm" variant="outline" disabled={busy} onClick={() => void run(() => supabase.rpc('decide_revision_round', { _task_id: task.id, _accept: false }))}>Decline</Button></div>}
      {isWorker && <p className="mt-2 text-xs text-muted-foreground">Waiting for the client to respond.</p>}
    </div>}
    {task.status === 'approved' && isClient && <div className="space-y-2 text-sm">
      {canDispute(task, now)
        ? <><p className="text-muted-foreground">You can raise a dispute until {new Date(task.dispute_deadline!).toLocaleString()}.</p>
          <div className="flex flex-wrap gap-2"><Button size="sm" disabled={busy} onClick={() => void run(() => supabase.rpc('mark_task_delivered_final', { _task_id: task.id }))}>Mark as Used/Delivered Final</Button>
          <Button size="sm" variant="destructive" disabled={busy} onClick={() => setMode('dispute')}>Dispute</Button></div>
          <p className="text-xs text-muted-foreground">Marking as final gives up dispute rights for this task. The chat stays open.</p></>
        : <p className="text-muted-foreground">{task.auto_approved_at ? 'Approved automatically because the work was not reviewed within 24 hours. No further revisions or disputes are possible.' : task.delivered_final_at ? 'Marked as used/delivered final. Dispute rights were forfeited.' : 'The dispute window has closed.'}</p>}
    </div>}
    {mode && <div className="space-y-2">
      <Label htmlFor="aftercare-note">Dispute reason (optional)</Label>
      <Textarea id="aftercare-note" maxLength={2000} value={note} onChange={e => setNote(e.target.value)} />
      <div className="flex gap-2"><Button size="sm" disabled={busy} onClick={() => void run(() => supabase.rpc('review_submission', { _task_id: task.id, _action: 'dispute', _comment: note }))}>Raise dispute</Button><Button size="sm" variant="ghost" onClick={() => setMode(null)}>Cancel</Button></div>
    </div>}
    {sentBack && <div className="rounded-md border border-border bg-muted/40 p-3 text-sm"><p className="font-semibold">{task.rejected_at ? 'The client rejected the work' : 'The client asked for changes'}</p><p className="mt-1 whitespace-pre-wrap break-words">{task.revision_note}</p><p className="mt-2 text-xs text-muted-foreground">{isWorker ? 'If these changes go beyond the original task, propose an extra charge below before you start; the client approves or declines it, and you can send a new amount if it is declined. Changes within the original task carry no extra charge.' : 'If the professional proposes an extra charge for these changes, you approve or decline it here before the work continues.'}</p></div>}
    {(task.status === 'approved' || task.status === 'resolved' || sentBack) && <ExtraCharges task={task} userId={userId} canPropose={isWorker} onChanged={onChanged} />}
    {error && <p role="alert" className="text-sm text-destructive">{professionalWording(error)}</p>}
  </div>;
}
