import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { ratingLabelsFor } from '@/lib/ratings';
import type { Tables } from '@/integrations/supabase/types';
import { toast } from '@/hooks/use-toast';

type ReviewRating = Tables<'ratings'> & { title: string; worker_name: string; client_name: string };
export function RatingReview() {
  const [page, setPage] = useState(0);
  const [busy, setBusy] = useState<string | null>(null);
  const { data, isLoading, error, refetch } = useQuery({ queryKey: ['admin-rating-review', page], queryFn: async () => {
    const { data, error } = await supabase.rpc('admin_rating_queue', { _page: page });
    if (error) throw error;
    return data as unknown as { total: number; ratings: ReviewRating[] };
  } });
  const decide = async (id: string, action: string) => {
    setBusy(id);
    const { error } = await supabase.rpc('admin_review_rating', { _rating_id: id, _action: action });
    setBusy(null);
    if (error) { toast({ title: 'Rating decision could not be saved', variant: 'destructive' }); return; }
    toast({ title: action === 'approved' ? 'Rating published' : 'Rating held privately' });
    await refetch();
  };
  return <section className="space-y-5 pt-5"><div className="flex items-center justify-between gap-3"><h2 className="text-xl font-semibold">Rating Review</h2><Button variant="outline" size="sm" onClick={() => void refetch()}>Refresh</Button></div>
    {isLoading ? <p role="status">Loading ratings…</p> : error ? <p role="alert" className="text-destructive">Ratings could not be loaded.</p> : <>
      {!data?.ratings.length && <p className="text-sm text-muted-foreground">No ratings awaiting review.</p>}
      <div className="grid gap-4">{data?.ratings.map(r => <article key={r.id} className="rounded-lg border border-border bg-card p-5">
        <div className="flex flex-wrap justify-between gap-3"><div><h3 className="font-semibold">{r.title}</h3><p className="mt-1 text-sm text-muted-foreground">{r.client_name} → {r.worker_name}</p></div><Badge variant="outline">{r.status === 'held' ? 'Held' : Date.parse(r.created_at) + 48 * 3600000 <= Date.now() ? 'Auto-published' : 'Under review'}</Badge></div>
        <dl className="my-4 grid gap-2 sm:grid-cols-2">{ratingLabelsFor(r.would_rehire === null ? 'worker' : 'client').map(f => <div key={f.key} className="flex justify-between gap-3 text-sm"><dt>{f.label}</dt><dd className="font-semibold">{r[f.key]}/5</dd></div>)}</dl>
        {r.comment && <p className="mb-4 whitespace-pre-wrap break-words text-sm">“{r.comment}”</p>}
        {r.would_rehire !== null && <p className="mb-3 text-sm">Would rehire: {r.would_rehire ? 'Yes' : 'No'}</p>}
        <p className="mb-3 text-xs text-muted-foreground">Submitted {new Date(r.created_at).toLocaleString()} · Publishes {new Date(Date.parse(r.created_at) + 48 * 3600000).toLocaleString()}</p>
        <div className="flex gap-2"><Button size="sm" disabled={busy === r.id} onClick={() => void decide(r.id, 'approved')}>Approve</Button><Button size="sm" variant="outline" disabled={busy === r.id || r.status === 'held'} onClick={() => void decide(r.id, 'held')}>Hold</Button></div>
      </article>)}</div>
      {(data?.total ?? 0) > 25 && <div className="flex items-center gap-3"><Button variant="outline" disabled={page === 0} onClick={() => setPage(p => p - 1)}>Previous</Button><span>Page {page + 1}</span><Button variant="outline" disabled={(page + 1) * 25 >= (data?.total ?? 0)} onClick={() => setPage(p => p + 1)}>Next</Button></div>}
    </>}
  </section>;
}