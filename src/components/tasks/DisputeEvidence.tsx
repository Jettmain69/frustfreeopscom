import { professionalWording } from "@/lib/member-wording";
import { MilestoneValuation } from '@/components/milestones/MilestoneValuation';
import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { FileText, LoaderCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { CurrencyInput } from '@/components/ui/currency-input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { supabase } from '@/integrations/supabase/client';
import type { Tables } from '@/integrations/supabase/types';
import { TaskChat } from './TaskChat';
import { DisputeEvidenceLinks } from './DisputeEvidenceLinks';
import { TaskTimeline } from './TaskTimeline';
import { ExtraCharges } from './TaskAftercare';
import { useAuth } from '@/contexts/auth-context';
import { actionLabels, allocationFor, money, timestamp } from '@/lib/disputes';
import type { AdminTask, ResolutionAction } from '@/lib/disputes';
import { disputeRaisedByLabel } from '@/lib/disputes';
import { toast } from '@/hooks/use-toast';

type Evidence = {
  submissions: (Tables<'submissions'> & { worker_name: string | null })[];
  messages: Tables<'task_messages'>[];
  resolution: Tables<'dispute_resolutions'> | null;
  recordings?: Tables<'task_recordings'>[];
  events: Tables<'task_events'>[];
};

export function DisputeEvidence({ task, onResolved }: { task: AdminTask; onResolved: () => void }) {
  const { user, teamRole } = useAuth();
  // The Admin team reads the conversation and records the decision; writing into it stays with the Super Admin.
  const owner = teamRole === 'super_admin';
  const [data, setData] = useState<Evidence | null>(null);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  const [action, setAction] = useState<ResolutionAction | null>(null);
  const [worker, setWorker] = useState('');
  const [client, setClient] = useState('');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');
  useEffect(() => {
    let active = true;
    setData(null); setError('');
    void supabase.rpc('admin_task_detail', { _task_id: task.id }).then(result => {
      if (!active) return;
      if (result.error) setError('Task evidence could not be loaded.');
      else setData(result.data as unknown as Evidence);
    });
    return () => { active = false; };
  }, [task.id, task.status, retry]);
  const openFile = async (path: string) => {
    const { data: file, error: fileError } = await supabase.storage.from('submission-files').createSignedUrl(path, 300);
    if (fileError || !file) { toast({ title: 'File could not be opened', variant: 'destructive' }); return; }
    window.open(file.signedUrl, '_blank', 'noopener,noreferrer');
  };
  const resolve = async (event: FormEvent) => {
    event.preventDefault(); if (!action || saving) return;
    const allocation = allocationFor(Number(task.price), action, worker, client);
    if (!allocation) { setSaveError(`Amounts must total ${money(task.price)} with no negative amounts or fractions of a cent.`); return; }
    setSaving(true); setSaveError('');
    const { error: resolutionError } = await supabase.rpc('admin_resolve_dispute', { _task_id: task.id, _action: action, _worker_amount: allocation.worker, _client_amount: allocation.client, _note: note.trim() });
    setSaving(false);
    if (resolutionError) { setSaveError('Decision could not be recorded. The dispute may already be resolved. Refresh and try again.'); return; }
    setAction(null);
    toast({ title: 'Dispute resolved', description: 'Decision recorded; no money was transferred.' });
    onResolved();
  };
  const allocation = action ? allocationFor(Number(task.price), action, worker, client) : null;
  return <div className="mt-5 min-w-0 space-y-6 border-t border-border pt-5">
    <section>
      <h3 className="font-semibold">Task details</h3>
      <p className="mt-2 whitespace-pre-wrap break-words text-sm">{task.description}</p>
      <dl className="mt-3 grid gap-3 text-sm sm:grid-cols-2">
        {task.min_price !== null && task.max_price !== null && <div><dt className="text-muted-foreground">Budget range</dt><dd>{money(task.min_price)} – {money(task.max_price)}</dd></div>}
        {task.approved_price !== null && <div><dt className="text-muted-foreground">Approved price</dt><dd>{money(task.approved_price)}</dd></div>}
        <div><dt className="text-muted-foreground">Client</dt><dd className="break-all">{task.client_name ?? task.client_id} · {task.client_email ?? '—'}</dd></div>
        <div><dt className="text-muted-foreground">Professional</dt><dd className="break-all">{task.worker_name ?? task.locked_by ?? 'Unassigned'} · {task.worker_email ?? '—'}</dd></div>
        <div><dt className="text-muted-foreground">Created</dt><dd>{timestamp(task.created_at)}</dd></div>
        <div><dt className="text-muted-foreground">Deadline</dt><dd>{task.deadline ? timestamp(task.deadline) : 'Not set'}</dd></div>
        <div><dt className="text-muted-foreground">Locked</dt><dd>{task.locked_at ? timestamp(task.locked_at) : '—'}</dd></div>
        <div><dt className="text-muted-foreground">Lock expiry</dt><dd>{task.lock_expires_at ? timestamp(task.lock_expires_at) : '—'}</dd></div>
      </dl>
      {task.support_alerted_at && <p className="mt-4 inline-flex rounded-md border border-destructive/50 bg-destructive/10 px-2 py-1 text-xs font-semibold text-destructive">Support alerted: all admins tagged {timestamp(task.support_alerted_at)}</p>}
      {task.dispute_deadline && <p className="mt-2 text-xs text-muted-foreground">Dispute window {task.delivered_final_at ? 'forfeited (marked final)' : `until ${timestamp(task.dispute_deadline)}`}</p>}
      {(task.status === 'disputed' || task.status === 'resolved' || task.dispute_reason) && <div className="mt-4 border-l-2 border-destructive pl-3"><h4 className="text-sm font-semibold">{disputeRaisedByLabel(task)}</h4><p className="mt-1 whitespace-pre-wrap break-words text-sm">{task.dispute_reason || 'No reason provided.'}</p></div>}
      {task.revision_note && <p className="mt-3 whitespace-pre-wrap text-sm">Revision note: {task.revision_note}</p>}
      {task.pricing_review_comment && <p className="mt-3 whitespace-pre-wrap break-words text-sm">Pricing review comment: {task.pricing_review_comment}</p>}
    </section>
    {error && <div role="alert"><p className="text-sm text-destructive">{professionalWording(error)}</p><Button className="mt-2" variant="outline" onClick={() => setRetry(n => n + 1)}>Retry evidence</Button></div>}
    {!data && !error && <p role="status" className="flex gap-2 text-sm text-muted-foreground"><LoaderCircle className="h-4 w-4 animate-spin" />Loading evidence…</p>}
    {data && <>
      <DisputeEvidenceLinks taskId={task.id} canAdd={false} />
      <TaskTimeline taskId={task.id} />
      <MilestoneValuation taskId={task.id} />
      <section><h3 className="font-semibold">Professional submissions ({data.submissions.length})</h3>
        {!data.submissions.length && <p className="mt-2 text-sm text-muted-foreground">No work submitted.</p>}
        {data.submissions.map(sub => <article key={sub.id} className="mt-3 space-y-2 border-l-2 border-border pl-3 text-sm">
          <p className="text-muted-foreground">{sub.worker_name ?? sub.worker_id} · {timestamp(sub.submitted_at)}</p>
          {sub.deliverable_text && <p className="whitespace-pre-wrap break-words">{sub.deliverable_text}</p>}
          {sub.deliverable_url && (/^https?:\/\//i.test(sub.deliverable_url) ? <a className="block break-all text-primary underline" href={sub.deliverable_url} target="_blank" rel="noopener noreferrer">{sub.deliverable_url}</a> : <p className="break-all">{sub.deliverable_url}</p>)}
          {sub.deliverable_file_path && <Button variant="outline" size="sm" onClick={() => { if (sub.deliverable_file_path) void openFile(sub.deliverable_file_path); }}><FileText className="h-4 w-4" />Open submitted file</Button>}
        </article>)}
      </section>
      <section><h3 className="font-semibold">Meeting recordings ({data.recordings?.length ?? 0})</h3>
        {!data.recordings?.length ? <p className="mt-2 text-sm text-muted-foreground">No recording links were added to this task.</p>
          : <ul className="mt-2 space-y-2 text-sm">{data.recordings.map(r => <li key={r.id}><span className="text-muted-foreground">{r.label || 'Meeting recording'} · added by the {r.party} · {timestamp(r.created_at)}</span>{/^https:\/\//i.test(r.url) && <a className="block break-all text-primary underline" href={r.url} target="_blank" rel="noopener noreferrer">{r.url}</a>}</li>)}</ul>}
      </section>
      <section><h3 className="font-semibold">Task conversation ({data.messages.length})</h3><TaskChat taskId={task.id} canSend={owner && task.status === 'disputed'} /></section>
      {user && owner && (task.status === 'resolved' || task.status === 'approved') && <ExtraCharges task={task} userId={user.id} canPropose />}
      {data.resolution && <section className="border-l-2 border-primary pl-3 text-sm">
        <h3 className="font-semibold">{actionLabels[data.resolution.action as ResolutionAction]}</h3>
        <p className="mt-2">Professional: {money(data.resolution.worker_amount)} · Client: {money(data.resolution.client_amount)}</p>
        <p className="mt-1 break-all text-muted-foreground">Recorded by {data.resolution.admin_name} ({data.resolution.admin_email}) · {timestamp(data.resolution.created_at)}</p>
        <p className="mt-1 break-all text-xs text-muted-foreground">Admin ID: {data.resolution.admin_id}</p>
        {data.resolution.note && <p className="mt-2 whitespace-pre-wrap break-words">{data.resolution.note}</p>}
        <p className="mt-2 text-muted-foreground">Decision recorded · No money transferred</p>
      </section>}
      <section><h3 className="font-semibold">Task audit history</h3><ol className="mt-3 space-y-3 text-sm">
        {data.events.map(event => <li key={event.id} className="border-l-2 border-border pl-3">
          <p>{event.event === 'existing_task_snapshot' ? 'Existing task snapshot' : event.event === 'created' ? 'Task created' : 'Task changed'} · {timestamp(event.created_at)}</p>
          <p className="break-all text-xs text-muted-foreground">{event.actor_email || event.actor_id || 'System / historical snapshot'}</p>
          <details className="mt-1"><summary className="cursor-pointer text-primary">Recorded details</summary><pre className="mt-2 max-h-72 overflow-auto whitespace-pre-wrap break-all text-xs">{JSON.stringify({ before: event.previous_state, after: event.task_state }, null, 2)}</pre></details>
        </li>)}
      </ol></section>
      {task.status === 'disputed' && !data.resolution && <section className="border-t border-border pt-4"><h3 className="font-semibold">Resolve dispute</h3><div className="mt-3 flex flex-wrap gap-2">
        {(['release', 'refund', 'split'] as const).map(value => <Button key={value} variant={value === 'release' ? 'default' : 'outline'} onClick={() => { setAction(value); setWorker(''); setClient(''); setNote(''); setSaveError(''); }}>{actionLabels[value]}</Button>)}
      </div></section>}
    </>}
    <Dialog open={action !== null} onOpenChange={open => { if (!open && !saving) setAction(null); }}>
      <DialogContent className="workspace-theme max-h-[90vh] overflow-y-auto bg-card text-card-foreground">
        <DialogHeader><DialogTitle>{action ? actionLabels[action] : 'Resolve dispute'}</DialogTitle><DialogDescription>{task.title} · Fixed price {money(task.price)}. This records a final decision only; no money will be transferred.</DialogDescription></DialogHeader>
        <form className="space-y-4" onSubmit={resolve}>
          {action === 'split' && <div className="grid gap-4 sm:grid-cols-2"><div className="space-y-2"><Label htmlFor="allocation-worker">Professional amount (USD)</Label><CurrencyInput id="allocation-worker" min="0" required value={worker} onChange={e => setWorker(e.target.value)} /></div><div className="space-y-2"><Label htmlFor="allocation-client">Client amount (USD)</Label><CurrencyInput id="allocation-client" min="0" required value={client} onChange={e => setClient(e.target.value)} /></div></div>}
          {allocation && <p className="text-sm">Professional: {money(allocation.worker)} · Client: {money(allocation.client)}</p>}
          <div className="space-y-2"><Label htmlFor="resolution-note">Decision note (optional)</Label><Textarea id="resolution-note" maxLength={2000} value={note} onChange={e => setNote(e.target.value)} /></div>
          {saveError && <p role="alert" className="text-sm text-destructive">{professionalWording(saveError)}</p>}
          <div className="flex justify-end gap-2"><Button type="button" variant="outline" disabled={saving} onClick={() => setAction(null)}>Cancel</Button><Button type="submit" disabled={saving}>{saving ? 'Recording…' : 'Confirm resolution'}</Button></div>
        </form>
      </DialogContent>
    </Dialog>
  </div>;
}
