import { useEffect, useState } from 'react';
import { Check, RotateCcw, X, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { CurrencyInput } from '@/components/ui/currency-input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { TaskStatusBadge } from '@/components/tasks/TaskStatusBadge';
import { money, timestamp, type AdminTask } from '@/lib/disputes';
import { approvedPriceInRange } from '@/lib/tasks';
import { supabase } from '@/integrations/supabase/client';
import { toast } from '@/hooks/use-toast';

type Action = 'approve' | 'revision' | 'decline';
const labels: Record<Action, string> = { approve: 'Approve', revision: 'Request Changes', decline: 'Decline' };

export function PricingReview({ onReviewed }: { onReviewed: () => void }) {
  const [tasks, setTasks] = useState<AdminTask[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(0);
  const [refresh, setRefresh] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [decision, setDecision] = useState<{ task: AdminTask; action: Action } | null>(null);
  const [price, setPrice] = useState('');
  const [comment, setComment] = useState('');
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true); setError('');
    void supabase.rpc('admin_task_list', { _status: 'pending_price_review', _page: page }).then(({ data, error: loadError }) => {
      if (!active) return;
      if (loadError) setError('Pricing review tasks could not be loaded.');
      else {
        const result = data as unknown as { tasks: AdminTask[]; total: number };
        setTasks(result.tasks); setTotal(result.total);
        if (!result.tasks.length && page > 0) setPage(page - 1);
      }
      setLoading(false);
    });
    return () => { active = false; };
  }, [page, refresh]);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!decision || saving) return;
    const { task, action } = decision;
    if (action === 'approve' && (!price.trim() || task.min_price === null || task.max_price === null || !approvedPriceInRange(Number(price), task.min_price, task.max_price))) {
      setSaveError('Enter a final USD price within the stated range, with no more than two decimals.'); return;
    }
    if (action !== 'approve' && !comment.trim()) { setSaveError('Enter a comment or reason for the client.'); return; }
    setSaving(true); setSaveError('');
    const { error: reviewError } = await supabase.rpc('admin_review_task_pricing', {
      _task_id: task.id, _action: action, _approved_price: action === 'approve' ? Number(price) : undefined, _comment: comment.trim(),
    });
    setSaving(false);
    if (reviewError) { setSaveError(reviewError.message); return; }
    setDecision(null); setRefresh(n => n + 1); onReviewed();
    toast({ title: action === 'approve' ? task.premium ? 'Price approved — matching workers notified' : 'Price approved — task is open' : action === 'revision' ? 'Changes requested' : 'Task declined' });
  };

  return <section className="space-y-5 pt-5">
    <div className="flex items-center justify-between gap-3"><h2 className="text-xl font-semibold">Pricing Review {loading ? '' : `(${total})`}</h2><Button variant="outline" size="icon" title="Refresh pricing review" aria-label="Refresh pricing review" onClick={() => setRefresh(n => n + 1)}><RefreshCw className="h-4 w-4" /></Button></div>
    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    {loading ? <p role="status" className="py-8 text-muted-foreground">Loading pricing review…</p> : !error && <>
      {!tasks.length && <p className="py-8 text-muted-foreground">No tasks awaiting pricing review.</p>}
      <div className="grid gap-4">{tasks.map(task => <article key={task.id} className="min-w-0 space-y-4 rounded-lg border border-border bg-card p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3"><h3 className="break-words text-lg font-semibold">{task.title}</h3><TaskStatusBadge status={task.status} /></div>
        <p className="whitespace-pre-wrap break-words text-sm leading-6">{task.description}</p>
        {task.premium && <div className="flex flex-wrap gap-2"><Badge>Premium placement</Badge>{task.tags.map(tag => <Badge variant="outline" key={tag}>{tag}</Badge>)}</div>}
        <dl className="grid gap-4 text-sm sm:grid-cols-2 lg:grid-cols-3">
          <div><dt className="text-muted-foreground">Minimum price</dt><dd className="mt-1 font-semibold tabular-nums">{money(task.min_price ?? 0)}</dd></div>
          <div><dt className="text-muted-foreground">Maximum price</dt><dd className="mt-1 font-semibold tabular-nums">{money(task.max_price ?? 0)}</dd></div>
          <div><dt className="text-muted-foreground">Category</dt><dd className="mt-1">{task.category}</dd></div>
          <div><dt className="text-muted-foreground">Client</dt><dd className="mt-1 break-words">{task.client_name ?? task.client_id}</dd><dd className="break-all text-muted-foreground">{task.client_email}</dd></div>
          <div><dt className="text-muted-foreground">Deadline</dt><dd className="mt-1">{task.deadline ? timestamp(task.deadline) : 'Not set'}</dd></div>
          <div><dt className="text-muted-foreground">Created</dt><dd className="mt-1">{timestamp(task.created_at)}</dd></div>
        </dl>
        <p className="break-all text-xs text-muted-foreground">Task ID: {task.id}</p>
        <div className="flex flex-wrap gap-2 border-t border-border pt-4">{(['approve', 'revision', 'decline'] as const).map(action => <Button key={action} variant={action === 'approve' ? 'default' : action === 'decline' ? 'destructive' : 'outline'} onClick={() => { setDecision({ task, action }); setPrice(''); setComment(''); setSaveError(''); }}>{action === 'approve' ? <Check /> : action === 'revision' ? <RotateCcw /> : <X />}{labels[action]}</Button>)}</div>
      </article>)}</div>
      {total > 25 && <div className="flex items-center justify-between gap-3"><Button variant="outline" disabled={page === 0} onClick={() => setPage(n => n - 1)}>Previous</Button><span className="text-sm text-muted-foreground">Page {page + 1} of {Math.ceil(total / 25)}</span><Button variant="outline" disabled={(page + 1) * 25 >= total} onClick={() => setPage(n => n + 1)}>Next</Button></div>}
    </>}
    <Dialog open={decision !== null} onOpenChange={open => { if (!open && !saving) setDecision(null); }}><DialogContent className="workspace-theme max-h-[90vh] overflow-y-auto bg-card text-card-foreground">
      <DialogHeader><DialogTitle>{decision ? labels[decision.action] : 'Pricing decision'}</DialogTitle><DialogDescription>{decision?.task.title}{decision && ` · ${money(decision.task.min_price ?? 0)} – ${money(decision.task.max_price ?? 0)}`}</DialogDescription></DialogHeader>
      <form onSubmit={submit} className="space-y-4">
        {decision?.action === 'approve' && <div className="space-y-2"><Label htmlFor="approved-price">Approved price (USD)</Label><CurrencyInput id="approved-price" min={decision.task.min_price ?? 0} max={decision.task.max_price ?? undefined} value={price} onChange={e => setPrice(e.target.value)} required /></div>}
        <div className="space-y-2"><Label htmlFor="pricing-comment">{decision?.action === 'approve' ? 'Comment (optional)' : decision?.action === 'decline' ? 'Decline reason' : 'Changes needed'}</Label><Textarea id="pricing-comment" maxLength={2000} required={decision?.action !== 'approve'} value={comment} onChange={e => setComment(e.target.value)} /></div>
        {saveError && <p role="alert" className="text-sm text-destructive">{saveError}</p>}
        <div className="flex flex-wrap justify-end gap-2"><Button type="button" variant="outline" disabled={saving} onClick={() => setDecision(null)}>Cancel</Button><Button type="submit" disabled={saving} variant={decision?.action === 'decline' ? 'destructive' : 'default'}>{saving ? 'Saving…' : 'Confirm decision'}</Button></div>
      </form>
    </DialogContent></Dialog>
  </section>;
}