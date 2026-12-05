import { useCallback, useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { CurrencyInput } from '@/components/ui/currency-input';
import { supabase } from '@/integrations/supabase/client';
import type { Tables } from '@/integrations/supabase/types';
import { money } from '@/lib/currency';
import { canDispute, isPostDelivery } from '@/lib/aftercare';
import { useLiveReload } from '@/hooks/use-live-updates';

type Task = Tables<'tasks'>;
type Charge = Tables<'task_extra_charges'>;

export function ExtraCharges({ task, userId, canPropose, onChanged }: { task: Task; userId: string; canPropose: boolean; onChanged?: () => void }) {
  const [charges, setCharges] = useState<Charge[]>([]);
  const [amount, setAmount] = useState('');
  const [description, setDescription] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    const { data } = await supabase.from('task_extra_charges').select('*').eq('task_id', task.id).order('created_at', { ascending: false });
    setCharges(data ?? []);
  }, [task.id]);
  useEffect(() => { void load(); }, [load]);
  useLiveReload(() => void load());
  const pending = charges.some(c => c.status === 'pending');
  const propose = async () => {
    setBusy(true); setError('');
    const { error: e } = await supabase.rpc('propose_extra_charge', { _task_id: task.id, _amount: Number(amount), _description: description });
    setBusy(false);
    if (e) { setError(e.message); return; }
    setAmount(''); setDescription(''); await load(); onChanged?.();
  };
  const decide = async (id: string, approve: boolean) => {
    setBusy(true); setError('');
    const { error: e } = await supabase.rpc('decide_extra_charge', { _charge_id: id, _approve: approve });
    setBusy(false);
    if (e) setError(e.message); else { await load(); onChanged?.(); }
  };
  const isClient = userId === task.client_id;
  return <section className="space-y-3 rounded-md border border-border p-4">
    <h4 className="text-sm font-semibold">Extra charges</h4>
    {!charges.length && <p className="text-sm text-muted-foreground">No extra charges proposed.</p>}
    {charges.map(c => <div key={c.id} className="flex flex-wrap items-center gap-2 text-sm">
      <span className="font-semibold tabular-nums">{money(c.extra_charge_amount)}</span>
      <Badge variant={c.status === 'approved' ? 'default' : 'outline'}>{c.status === 'pending' ? 'Awaiting client approval' : c.status === 'approved' ? 'Approved by client' : 'Declined'}</Badge>
      <span className="text-xs text-muted-foreground">by {c.proposer_role}</span>
      <p className="w-full whitespace-pre-wrap break-words text-muted-foreground">{c.description}</p>
      {isClient && c.status === 'pending' && <div className="flex gap-2"><Button size="sm" disabled={busy} onClick={() => void decide(c.id, true)}>Approve extra charge</Button><Button size="sm" variant="outline" disabled={busy} onClick={() => void decide(c.id, false)}>Decline</Button></div>}
    </div>)}
    {canPropose && !pending && <div className="space-y-2 border-t border-border pt-3">
      <p className="text-xs text-muted-foreground">The client must approve before additional work starts.</p>
      <Label htmlFor={`extra-${task.id}`}>Extra charge amount</Label>
      <CurrencyInput id={`extra-${task.id}`} min="0.01" step="0.01" value={amount} onChange={e => setAmount(e.target.value)} />
      <Label htmlFor={`extra-desc-${task.id}`}>What the additional work covers</Label>
      <Textarea id={`extra-desc-${task.id}`} maxLength={2000} value={description} onChange={e => setDescription(e.target.value)} />
      <Button size="sm" disabled={busy || !Number(amount) || !description.trim()} onClick={() => void propose()}>Propose extra charge</Button>
    </div>}
    {pending && !isClient && <p className="text-xs text-muted-foreground">Wait for client approval before starting the additional work.</p>}
    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
  </section>;
}

export function TaskAftercare({ taskId, userId, onChanged }: { taskId: string; userId: string; onChanged?: () => void }) {
  const [task, setTask] = useState<Task | null>(null);
  const [note, setNote] = useState('');
  const [mode, setMode] = useState<'propose' | 'dispute' | null>(null);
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
      <p className="font-semibold">Worker proposes changes</p>
      <p className="mt-1 whitespace-pre-wrap break-words">{task.worker_revision_proposal}</p>
      {isClient && <div className="mt-2 flex gap-2"><Button size="sm" disabled={busy} onClick={() => void run(() => supabase.rpc('decide_revision_round', { _task_id: task.id, _accept: true }))}>Accept revision round</Button><Button size="sm" variant="outline" disabled={busy} onClick={() => void run(() => supabase.rpc('decide_revision_round', { _task_id: task.id, _accept: false }))}>Decline</Button></div>}
      {isWorker && <p className="mt-2 text-xs text-muted-foreground">Waiting for the client to respond.</p>}
    </div>}
    {isWorker && preApproval && !task.worker_revision_proposal && mode !== 'propose' && <Button size="sm" variant="outline" onClick={() => setMode('propose')}>Request Revision Round</Button>}
    {task.status === 'approved' && isClient && <div className="space-y-2 text-sm">
      {canDispute(task, now)
        ? <><p className="text-muted-foreground">You can raise a dispute until {new Date(task.dispute_deadline!).toLocaleString()}.</p>
          <div className="flex flex-wrap gap-2"><Button size="sm" disabled={busy} onClick={() => void run(() => supabase.rpc('mark_task_delivered_final', { _task_id: task.id }))}>Mark as Used/Delivered Final</Button>
          <Button size="sm" variant="destructive" disabled={busy} onClick={() => setMode('dispute')}>Dispute</Button></div>
          <p className="text-xs text-muted-foreground">Marking as final gives up dispute rights for this task. The chat stays open.</p></>
        : <p className="text-muted-foreground">{task.auto_approved_at ? 'Approved automatically because the work was not reviewed within 24 hours. No further revisions or disputes are possible.' : task.delivered_final_at ? 'Marked as used/delivered final. Dispute rights were forfeited.' : 'The dispute window has closed.'}</p>}
    </div>}
    {mode && <div className="space-y-2">
      <Label htmlFor="aftercare-note">{mode === 'propose' ? 'What changes do you propose?' : 'Dispute reason (optional)'}</Label>
      <Textarea id="aftercare-note" maxLength={2000} value={note} onChange={e => setNote(e.target.value)} />
      <div className="flex gap-2"><Button size="sm" disabled={busy || (mode === 'propose' && !note.trim())} onClick={() => void run(() => mode === 'propose' ? supabase.rpc('propose_revision_round', { _task_id: task.id, _note: note }) : supabase.rpc('review_submission', { _task_id: task.id, _action: 'dispute', _comment: note }))}>{mode === 'propose' ? 'Send proposal' : 'Raise dispute'}</Button><Button size="sm" variant="ghost" onClick={() => setMode(null)}>Cancel</Button></div>
    </div>}
    {sentBack && <div className="rounded-md border border-border bg-muted/40 p-3 text-sm"><p className="font-semibold">{task.rejected_at ? 'The client rejected the work' : 'The client asked for changes'}</p><p className="mt-1 whitespace-pre-wrap break-words">{task.revision_note}</p><p className="mt-2 text-xs text-muted-foreground">{isWorker ? 'If these changes go beyond the original task, propose an extra charge below before you start; the client approves or declines it, and you can send a new amount if it is declined. Changes within the original task carry no extra charge.' : 'If the worker proposes an extra charge for these changes, you approve or decline it here before the work continues.'}</p></div>}
    {(task.status === 'approved' || task.status === 'resolved' || sentBack) && <ExtraCharges task={task} userId={userId} canPropose={isWorker} onChanged={onChanged} />}
    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
  </div>;
}
