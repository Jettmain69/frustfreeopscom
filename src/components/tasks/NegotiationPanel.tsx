import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, CreditCard, ExternalLink, LoaderCircle, ShieldCheck, Star, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { TaskChat } from './TaskChat';
import { money } from '@/lib/currency';
import { acceptNeedsPayment, canDecideNegotiation, canMessageNegotiation, type Negotiation } from '@/lib/negotiations';
import { startWhopCheckout } from '@/lib/checkout';
import { supabase } from '@/integrations/supabase/client';
import { UserAvatar } from '@/components/app/UserAvatar';
import { useWorkerProfile } from '@/components/app/WorkerReputation';

/** Everything a client needs to decide on an interested worker: picture, experience, skills and past work. */
function ApplicantProfile({ negotiation: n }: { negotiation: Negotiation }) {
  const { data, isLoading, error } = useWorkerProfile(n.worker_id);
  const history = data?.history ?? [];
  const completed = history.filter(h => h.status === 'approved' || h.status === 'resolved');
  const rated = history.some(h => h.score !== null);
  const tags = [...new Set([...(data?.work_categories ?? []), ...(data?.skills ?? [])])];
  return <section aria-labelledby="applicant-heading" className="rounded-lg border border-border bg-background p-4">
    <div className="flex flex-wrap items-center gap-4">
      <UserAvatar name={n.worker_name} path={data?.avatar_url ?? n.worker_avatar_url} className="h-16 w-16" fallbackClassName="text-lg" />
      <div className="min-w-0 flex-1">
        <h3 id="applicant-heading" className="break-words text-lg font-semibold">{data?.name ?? n.worker_name}</h3>
        <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground">
          {data?.verified && <Badge className="gap-1"><ShieldCheck className="h-3 w-3" aria-hidden="true" />Verified</Badge>}
          {data && <span className="inline-flex items-center gap-1"><Star className="h-4 w-4 fill-primary text-primary" aria-hidden="true" />{rated ? `${Number(data.rating_avg).toFixed(1)} rating` : 'No ratings yet'}</span>}
          {data && <span><strong className="text-foreground">{completed.length}</strong> completed of {history.length} taken</span>}
          {data?.years_experience != null && <span><strong className="text-foreground">{data.years_experience}</strong> {data.years_experience === 1 ? 'year' : 'years'} of experience</span>}
          {data?.rehire_percent != null && <span>{data.rehire_percent}% would rehire</span>}
        </div>
      </div>
    </div>
    {isLoading && <LoaderCircle className="mt-4 h-5 w-5 animate-spin text-primary" aria-label="Loading worker profile" />}
    {error && <p role="alert" className="mt-4 text-sm text-destructive">This worker's profile could not be loaded. Please close and try again.</p>}
    {data && <>
      <div className="mt-4"><h4 className="text-sm font-semibold">About</h4><p className="mt-1 whitespace-pre-wrap break-words text-sm text-muted-foreground">{data.bio || "This worker hasn't added a bio yet."}</p></div>
      {tags.length > 0 && <div className="mt-4"><h4 className="text-sm font-semibold">Skills</h4><div className="mt-2 flex flex-wrap gap-2">{tags.map(t => <Badge key={t} variant="outline">{t}</Badge>)}</div></div>}
      {data.portfolio_url && /^https?:\/\//i.test(data.portfolio_url) && <a href={data.portfolio_url} target="_blank" rel="noopener noreferrer" className="mt-4 inline-flex items-center gap-1 break-all text-sm font-medium text-primary underline"><ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />View portfolio</a>}
      <div className="mt-4">
        <h4 className="text-sm font-semibold">Past work</h4>
        {!history.length ? <p className="mt-1 text-sm text-muted-foreground">No tasks on FrustFreeOps yet.</p> : <ul className="mt-2 divide-y divide-border rounded-md border border-border">{history.slice(0, 5).map(h => <li key={h.id} className="p-3 text-sm">
          <div className="flex flex-wrap items-center justify-between gap-2"><span className="min-w-0 break-words font-medium">{h.title}</span><span className="text-muted-foreground">{h.score ? `${h.score}/5` : h.status === 'released' ? 'Not completed' : h.status === 'approved' || h.status === 'resolved' ? 'Completed' : 'In progress'}</span></div>
          <p className="text-xs text-muted-foreground">{h.category} · {money(h.price)}</p>
          {h.comment?.trim() && <p className="mt-1 text-xs italic text-muted-foreground">“{h.comment}”</p>}
        </li>)}</ul>}
      </div>
      <Link to={`/workers/${n.worker_id}`} target="_blank" rel="noopener noreferrer" className="mt-4 inline-block text-sm font-medium text-primary hover:underline">Open full profile →</Link>
    </>}
  </section>;
}

export function NegotiationPanel({ negotiation: n, userId, onChanged }: { negotiation: Negotiation; userId: string; onChanged: () => Promise<void> }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const isClient = n.client_id === userId;
  const payFirst = acceptNeedsPayment(n);
  const decide = async (accept: boolean) => {
    setBusy(true); setError('');
    const result = await supabase.rpc('decide_task_negotiation', { _negotiation_id: n.id, _accept: accept });
    if (result.error) { setError(result.error.message); await onChanged(); setBusy(false); return; }
    // Accepting on an unpaid task records the choice; the worker is assigned once the payment is confirmed.
    if (accept && !result.data?.paid_at) {
      try { window.location.assign(await startWhopCheckout({ kind: 'task', taskId: n.task_id })); return; }
      catch (e) { setError(e instanceof Error ? `${e.message} Your choice is saved — try the payment again.` : 'Payment could not be started. Your choice is saved — try again.'); }
    }
    await onChanged(); setBusy(false);
  };
  return <div className="space-y-5">
    {isClient && <ApplicantProfile negotiation={n} />}
    <div className="space-y-2 border-b border-border pb-4">
      <p className="text-sm font-semibold">{isClient ? 'Your task' : `Worker: ${n.worker_name}`} · {money(n.price)}</p>
      <p className="whitespace-pre-wrap break-words text-sm text-muted-foreground">{n.description}</p>
      {n.deadline && <p className="text-xs text-muted-foreground">Deadline: {new Date(n.deadline).toLocaleString()}</p>}
    </div>
    {n.status === 'active' && <p className="text-sm text-muted-foreground">{isClient
      ? (n.accept_on_payment && payFirst ? 'You accepted this worker. Complete the payment to assign them and start their work timer.' : payFirst ? 'This worker wants your task. Accept and pay to assign them and start their work timer, or decline to reopen it for other workers.' : 'This worker wants your task. Accept to assign them and start their work timer, or decline to reopen it for other workers.')
      : (n.accept_on_payment ? 'The client accepted you and is completing payment. The task is assigned to you as soon as it is confirmed.' : 'Waiting for the client to review your profile and accept or decline. There is no time limit.')}</p>}
    {n.status === 'declined' && <p className="text-sm text-muted-foreground">Worker declined · Conversation closed</p>}
    {n.status === 'accepted' && <p className="text-sm font-medium text-primary">Worker accepted</p>}
    <TaskChat key={n.id} taskId={n.task_id} negotiationId={n.id} canSend={canMessageNegotiation(n, userId)} />
    {canDecideNegotiation(n, userId) && <div className="flex flex-wrap gap-3 border-t border-border pt-4">
      <Button disabled={busy} onClick={() => void decide(true)}>{payFirst ? <CreditCard /> : <Check />}{busy ? 'Please wait…' : payFirst ? `Accept Worker & Pay ${money(n.amount_owed ?? n.price)}` : 'Accept Worker'}</Button>
      <Button disabled={busy} variant="outline" onClick={() => void decide(false)}><X />Decline Worker</Button>
    </div>}
    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
  </div>;
}
