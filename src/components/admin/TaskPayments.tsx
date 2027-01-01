import { professionalWording } from "@/lib/member-wording";
import { useEffect, useState } from 'react';
import { Ban, CheckCircle2, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { TaskStatusBadge } from '@/components/tasks/TaskStatusBadge';
import { money, timestamp, type AdminTask } from '@/lib/disputes';
import { taskAmountOwed } from '@/lib/checkout';
import { supabase } from '@/integrations/supabase/client';
import { toast } from '@/hooks/use-toast';

const FILTERS = [['payment_due', 'Payment Due'], ['open', 'Open'], ['pending_price_review', 'Pricing Review'], ['needs_client_revision', 'Needs Revision'], ['taken_down', 'Taken Down']] as const;
type Action = { task: AdminTask; kind: 'paid' | 'takedown' };

export function TaskPayments() {
  const [status, setStatus] = useState<(typeof FILTERS)[number][0]>('payment_due');
  const [tasks, setTasks] = useState<AdminTask[]>([]);
  const [loading, setLoading] = useState(true);
  const [refresh, setRefresh] = useState(0);
  const [action, setAction] = useState<Action | null>(null);
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');

  useEffect(() => {
    let active = true; setLoading(true);
    void supabase.rpc('admin_task_list', { _status: status, _page: 0 }).then(({ data, error }) => {
      if (!active) return;
      setTasks(error ? [] : ((data as unknown as { tasks: AdminTask[] }).tasks ?? []));
      if (error) toast({ variant: 'destructive', title: 'Could not load tasks' });
      setLoading(false);
    });
    return () => { active = false; };
  }, [status, refresh]);

  const confirm = async () => {
    if (!action) return;
    if (action.kind === 'takedown' && !note.trim()) { setSaveError('Enter a reason for the client.'); return; }
    setSaving(true); setSaveError('');
    const { error } = action.kind === 'paid'
      ? await supabase.rpc('admin_mark_task_paid', { _task_id: action.task.id, _note: note.trim() || undefined })
      : await supabase.rpc('admin_take_down_task', { _task_id: action.task.id, _reason: note.trim() });
    setSaving(false);
    if (error) { setSaveError(error.message); return; }
    toast({ title: action.kind === 'paid' ? 'Marked paid — task is now open to professionals' : 'Task taken down' });
    setAction(null); setRefresh(n => n + 1);
  };

  return <section className="space-y-5 pt-5">
    <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="text-xl font-semibold">Task Payments & Take-downs</h2><Button variant="outline" size="icon" aria-label="Refresh tasks" onClick={() => setRefresh(n => n + 1)}><RefreshCw className="h-4 w-4" /></Button></div>
    <div className="flex flex-wrap gap-2">{FILTERS.map(([value, label]) => <Button key={value} size="sm" variant={status === value ? 'default' : 'outline'} onClick={() => setStatus(value)}>{label}</Button>)}</div>
    {loading ? <p role="status" className="py-8 text-muted-foreground">Loading tasks…</p> : !tasks.length ? <p className="py-8 text-muted-foreground">No tasks here.</p> :
      <div className="grid gap-3">{tasks.map(t => <article key={t.id} className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-border bg-card p-4">
        <div className="min-w-0 space-y-1"><div className="flex flex-wrap items-center gap-2"><p className="break-words font-medium">{t.title}</p><TaskStatusBadge status={t.status} /></div>
          <p className="break-all text-sm text-muted-foreground">{t.client_name ?? t.client_email} · Created {timestamp(t.created_at)}</p>
          {t.approved_price !== null && <p className="text-sm tabular-nums">{money(t.approved_price)} + {money(t.platform_fee ?? 0)} fee = <span className="font-semibold">{money(taskAmountOwed(t.approved_price, t.platform_fee))}</span>{t.paid_at && ` · Paid ${timestamp(t.paid_at)}`}</p>}
          {t.taken_down_reason && <p className="break-words text-sm text-muted-foreground">Reason: {t.taken_down_reason}</p>}
        </div>
        {t.status !== 'taken_down' && <div className="flex flex-wrap gap-2">
          {(t.status === 'payment_due' || t.status === 'price_finalized') && <Button size="sm" onClick={() => { setAction({ task: t, kind: 'paid' }); setNote(''); setSaveError(''); }}><CheckCircle2 />Mark Paid</Button>}
          <Button size="sm" variant="destructive" onClick={() => { setAction({ task: t, kind: 'takedown' }); setNote(''); setSaveError(''); }}><Ban />Take Down</Button>
        </div>}
      </article>)}</div>}
    <Dialog open={action !== null} onOpenChange={open => { if (!open && !saving) setAction(null); }}><DialogContent className="workspace-theme bg-card text-card-foreground">
      <DialogHeader><DialogTitle>{action?.kind === 'paid' ? 'Confirm payment received' : 'Take down task'}</DialogTitle><DialogDescription className="break-words">{action?.task.title}{action?.kind === 'paid' && ` · ${money(taskAmountOwed(action.task.approved_price, action.task.platform_fee))}`}</DialogDescription></DialogHeader>
      <div className="space-y-2"><Label htmlFor="task-action-note">{action?.kind === 'paid' ? 'Payment reference (optional)' : 'Reason shown to the client'}</Label><Textarea id="task-action-note" maxLength={action?.kind === 'paid' ? 200 : 2000} value={note} onChange={e => setNote(e.target.value)} /></div>
      {action?.kind === 'takedown' && action.task.paid_at && <p className="text-sm text-muted-foreground">This task was already paid. Any refund must be handled in Whop.</p>}
      {saveError && <p role="alert" className="text-sm text-destructive">{professionalWording(saveError)}</p>}
      <div className="flex flex-wrap justify-end gap-2"><Button variant="outline" disabled={saving} onClick={() => setAction(null)}>Cancel</Button><Button variant={action?.kind === 'takedown' ? 'destructive' : 'default'} disabled={saving} onClick={() => void confirm()}>{saving ? 'Saving…' : action?.kind === 'paid' ? 'Payment confirmed · Open task' : 'Take down'}</Button></div>
    </DialogContent></Dialog>
  </section>;
}
