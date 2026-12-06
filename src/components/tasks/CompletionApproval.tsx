import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { CheckCircle2, Star } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { supabase } from '@/integrations/supabase/client';
import { ratingSummaryText } from '@/lib/ratings';
import { RatingForm } from './RatingForm';
import { money } from '@/lib/currency';
import { marketplaceFee } from '@/lib/wallet';
import { startHourlyCharge } from '@/lib/checkout';
import { formatHours, hourlyAmount } from '@/lib/hourly';

type Summary = { name: string; rating_avg: number; rating_count: number };
const shell = "workspace-theme max-h-[90vh] overflow-y-auto border-border bg-card text-card-foreground sm:max-w-lg";

/**
 * Approval as separate pop-ups: (1) approve or decline the completed work, which releases the worker's payment,
 * (2) the hire-again question with an optional comment, then (3) the confirmation with the worker's rating.
 */
export function CompletionApproval({ taskId, title, workerId, clientId, hourly, onApproved, onClose }: { hourly?: { rate: number; hours: number }; taskId: string; title: string; workerId: string | null; clientId: string; onApproved: () => void; onClose: () => void }) {
  const [step, setStep] = useState<'approve' | 'rehire' | 'done'>('approve');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [comment, setComment] = useState('');
  const [rated, setRated] = useState(false);
  const rating = useQuery({
    queryKey: ['worker-rating-summary', workerId], enabled: step === 'done' && !!workerId, staleTime: 0,
    queryFn: async () => { const { data, error } = await supabase.rpc('worker_rating_summary', { _worker_id: workerId! }); if (error) throw error; return data as unknown as Summary | null; },
  });
  const approve = async () => {
    setBusy(true); setError('');
    if (hourly) {
      // Hourly task: approving the hours charges the authorized card (or opens the payment page when the card cannot be charged).
      try {
        const result = await startHourlyCharge(taskId);
        if (result.url) { window.location.assign(result.url); return; }
      } catch (e) { setBusy(false); setError(e instanceof Error ? e.message : 'The hours could not be approved. Try again.'); return; }
      setBusy(false); setStep('rehire'); onApproved();
      return;
    }
    const { error } = await supabase.rpc('review_submission', { _task_id: taskId, _action: 'approve', _comment: null });
    setBusy(false);
    if (error) { setError('The approval could not be saved. Refresh the page and try again.'); return; }
    setStep('rehire');
    onApproved();
  };
  const answer = async (rehire: boolean) => {
    setBusy(true); setError('');
    const { error } = await supabase.rpc('answer_rehire_question', { _task_id: taskId, _would_rehire: rehire, _comment: comment.trim() || null });
    setBusy(false);
    if (error) { setError('Your answer could not be saved. Please try again.'); return; }
    setStep('done');
  };
  const summary = rating.data;
  const close = (open: boolean) => { if (!open && !busy) onClose(); };

  if (step === 'approve') return <Dialog key="approve" open onOpenChange={close}><DialogContent className={shell}>
    <DialogHeader><DialogTitle>Approve completed work for “{title}”</DialogTitle><DialogDescription>{hourly ? `Approving confirms ${formatHours(hourly.hours)} at ${money(hourly.rate)}/hr. Your authorized card is charged ${money(hourlyAmount(hourly.rate, hourly.hours) + marketplaceFee(hourlyAmount(hourly.rate, hourly.hours)))} (${money(hourlyAmount(hourly.rate, hourly.hours))} work plus the service fee), and the worker is paid once the payment is confirmed. Decline to go back without approving.` : 'Approving confirms the work is complete and releases the payment to the worker. Decline to go back without approving; you can still request a revision or open a dispute from the task.'}</DialogDescription></DialogHeader>
    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    <DialogFooter className="gap-2"><Button variant="outline" disabled={busy} onClick={onClose}>Decline</Button><Button disabled={busy} onClick={() => void approve()}><CheckCircle2 aria-hidden="true" />{busy ? 'Approving…' : hourly ? 'Approve hours and pay' : 'Approve'}</Button></DialogFooter>
  </DialogContent></Dialog>;

  if (step === 'rehire') return <Dialog key="rehire" open onOpenChange={close}><DialogContent className={shell}>
    <DialogHeader><DialogTitle>Would you hire this worker again?</DialogTitle><DialogDescription>{hourly ? `The hours for “${title}” are approved and your card is being charged.` : `The work for “${title}” is approved and the worker has been paid.`} Your answer helps other clients choose.</DialogDescription></DialogHeader>
    <div className="space-y-2"><Label htmlFor="rehire-comment">Comment (optional)</Label><Textarea id="rehire-comment" rows={3} maxLength={1000} value={comment} onChange={e => setComment(e.target.value)} placeholder="Anything you would like to add about working with them." /></div>
    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    <DialogFooter className="gap-2"><Button variant="outline" disabled={busy} onClick={() => void answer(false)}>No</Button><Button disabled={busy} onClick={() => void answer(true)}>Yes</Button></DialogFooter>
  </DialogContent></Dialog>;

  return <Dialog key="done" open onOpenChange={close}><DialogContent className={shell}>
    <DialogHeader><DialogTitle className="flex items-center gap-2"><CheckCircle2 className="h-5 w-5 text-primary" aria-hidden="true" />Work approved</DialogTitle><DialogDescription>{hourly ? `The hours for “${title}” are approved. The worker’s earnings are credited as soon as your payment is confirmed.` : `“${title}” is complete, and the worker’s net earnings have been credited to their wallet.`}</DialogDescription></DialogHeader>
    <div className="rounded-md border border-border p-4" aria-live="polite">
      <p className="text-xs uppercase text-muted-foreground">{rated ? 'Updated worker rating' : 'Worker rating'}</p>
      {rating.isLoading || rating.isFetching ? <p role="status" className="mt-2 text-sm text-muted-foreground">Loading rating…</p>
        : rating.isError || !summary ? <p role="alert" className="mt-2 text-sm text-muted-foreground">The rating could not be loaded. You can see it on the worker’s profile.</p>
        : <><p className="mt-2 flex items-center gap-2 text-2xl font-semibold"><Star className="h-5 w-5 fill-primary text-primary" aria-hidden="true" />{summary.rating_count > 0 ? Number(summary.rating_avg).toFixed(1) : 'No ratings yet'}</p>
          <p className="mt-1 text-sm text-muted-foreground">{summary.name} · {ratingSummaryText(summary.rating_count)}</p></>}
    </div>
    {workerId && !rated
      ? <RatingForm taskId={taskId} raterId={clientId} rateeId={workerId} rateeLabel="the worker" onDone={() => { setRated(true); void rating.refetch(); onApproved(); }} />
      : rated && <p className="text-sm text-muted-foreground">Thank you. Your rating has been saved and is included in the rating above.</p>}
    <div className="flex justify-end"><Button variant={rated ? 'default' : 'outline'} onClick={onClose}>{rated ? 'Done' : 'Rate later'}</Button></div>
  </DialogContent></Dialog>;
}
