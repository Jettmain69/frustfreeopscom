import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { CheckCircle2, Star } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { supabase } from '@/integrations/supabase/client';
import { ratingSummaryText } from '@/lib/ratings';
import { RatingForm } from './RatingForm';

type Summary = { name: string; rating_avg: number; rating_count: number };

/** Approval in two steps on one screen: the rehire question, then a confirmation that shows the worker's rating and refreshes it the moment the client rates them. */
export function CompletionApproval({ taskId, title, workerId, clientId, onApproved, onClose }: { taskId: string; title: string; workerId: string | null; clientId: string; onApproved: () => void; onClose: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [approved, setApproved] = useState(false);
  const [rated, setRated] = useState(false);
  const rating = useQuery({
    queryKey: ['worker-rating-summary', workerId], enabled: approved && !!workerId, staleTime: 0,
    queryFn: async () => { const { data, error } = await supabase.rpc('worker_rating_summary', { _worker_id: workerId! }); if (error) throw error; return data as unknown as Summary | null; },
  });
  const approve = async (rehire: boolean) => {
    setBusy(true); setError('');
    const { error } = await supabase.rpc('approve_task_completion', { _task_id: taskId, _would_rehire: rehire });
    setBusy(false);
    if (error) { setError('Approval could not be saved. Refresh and try again.'); return; }
    setApproved(true);
    onApproved();
  };
  const summary = rating.data;
  return <Dialog open onOpenChange={open => { if (!open && !busy) onClose(); }}><DialogContent className="workspace-theme max-h-[90vh] overflow-y-auto border-border bg-card text-card-foreground sm:max-w-lg">
    {!approved ? <>
      <DialogHeader><DialogTitle>Would you hire this worker again?</DialogTitle><DialogDescription>Approve completed work for “{title}”.</DialogDescription></DialogHeader>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      <div className="flex gap-3"><Button disabled={busy} onClick={() => void approve(true)}>Yes</Button><Button variant="outline" disabled={busy} onClick={() => void approve(false)}>No</Button><Button variant="ghost" disabled={busy} onClick={onClose}>Cancel</Button></div>
    </> : <>
      <DialogHeader><DialogTitle className="flex items-center gap-2"><CheckCircle2 className="h-5 w-5 text-primary" aria-hidden="true" />Work approved</DialogTitle><DialogDescription>“{title}” is complete and the net earnings have been credited to the worker’s wallet.</DialogDescription></DialogHeader>
      <div className="rounded-md border border-border p-4" aria-live="polite">
        <p className="text-xs uppercase text-muted-foreground">{rated ? 'Updated worker rating' : 'Worker rating'}</p>
        {rating.isLoading || rating.isFetching ? <p role="status" className="mt-2 text-sm text-muted-foreground">Loading rating…</p>
          : rating.isError || !summary ? <p role="alert" className="mt-2 text-sm text-muted-foreground">The rating could not be loaded. It shows on the worker’s profile.</p>
          : <><p className="mt-2 flex items-center gap-2 text-2xl font-semibold"><Star className="h-5 w-5 fill-primary text-primary" aria-hidden="true" />{summary.rating_count > 0 ? Number(summary.rating_avg).toFixed(1) : 'No ratings yet'}</p>
            <p className="mt-1 text-sm text-muted-foreground">{summary.name} · {ratingSummaryText(summary.rating_count)}</p></>}
      </div>
      {workerId && !rated
        ? <RatingForm taskId={taskId} raterId={clientId} rateeId={workerId} rateeLabel="the worker" onDone={() => { setRated(true); void rating.refetch(); onApproved(); }} />
        : rated && <p className="text-sm text-muted-foreground">Thanks — your rating is saved and already counted above.</p>}
      <div className="flex justify-end"><Button variant={rated ? 'default' : 'outline'} onClick={onClose}>{rated ? 'Done' : 'Rate later'}</Button></div>
    </>}
  </DialogContent></Dialog>;
}
