import { professionalWording } from "@/lib/member-wording";
import { useEffect, useState } from 'react';
import { Check, LoaderCircle, RefreshCw, ShieldCheck, Star } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import type { Tables } from '@/integrations/supabase/types';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Label } from '@/components/ui/label';
import { Slider } from '@/components/ui/slider';
import { FavoriteWorkerButton } from '@/components/app/WorkerCard';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
type Worker = { user_id: string; name: string; rating_avg: number; verified: boolean; work_categories: string[]; skills: string[] };
export function BrowseRatedWorkers({ tasks, onSelected }: { tasks: Tables<'tasks'>[]; onSelected: (task: Tables<'tasks'>) => Promise<void> }) {
  const [workers, setWorkers] = useState<Worker[]>([]);
  const [page, setPage] = useState(0);
  const [total, setTotal] = useState(0);
  const [refresh, setRefresh] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [taskId, setTaskId] = useState('');
  const [minRating, setMinRating] = useState(4.2);
  const available = tasks.filter(t => t.status === 'open' && t.approved_price !== null && !t.locked_by && !t.active_negotiation_id && (!t.deadline || new Date(t.deadline).getTime() > Date.now()));
  const selectedId = available.some(t => t.id === taskId) ? taskId : '';
  useEffect(() => {
    let active = true;
    setLoading(true); setError('');
    void supabase.rpc('browse_rated_workers', { _page: page, _min_rating: minRating }).then(({ data, error: e }) => {
      if (!active) return;
      if (e) setError(e.message);
      else { const result = data as unknown as { workers: Worker[]; total: number }; setWorkers(result.workers); setTotal(result.total); }
      setLoading(false);
    });
    return () => { active = false; };
  }, [page, refresh, minRating]);
  const selectWorker = async (workerId: string) => {
    if (!selectedId || busy) return;
    setBusy(workerId); setError('');
    const { data, error: e } = await supabase.rpc('select_rated_worker', { _task_id: selectedId, _worker_id: workerId });
    if (e || !data) { setError(e?.message ?? 'Professional selection could not be saved.'); setBusy(null); return; }
    await onSelected(data); setTaskId(''); setBusy(null);
  };
  return <section className="space-y-5 pt-6">
    <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="text-xl font-semibold">Browse Rated Professionals</h2><Button size="icon" variant="outline" aria-label="Refresh rated professionals" title="Refresh rated professionals" onClick={() => setRefresh(n => n + 1)}><RefreshCw className="h-4 w-4" /></Button></div>
    <div className="max-w-xl space-y-2"><Label htmlFor="rated-worker-task">Task to assign</Label><Select value={selectedId} onValueChange={setTaskId}><SelectTrigger id="rated-worker-task"><SelectValue placeholder="Choose an approved, open task" /></SelectTrigger><SelectContent>{available.map(t => <SelectItem key={t.id} value={t.id}>{t.title}</SelectItem>)}</SelectContent></Select><p className="text-xs text-muted-foreground">Selection is final. The work timer starts immediately.</p></div>
    <div className="max-w-xl space-y-2"><Label htmlFor="rated-min">Minimum rating: {minRating === 0 ? 'Show everyone' : `${minRating.toFixed(1)}+`}</Label>
      <Slider id="rated-min" min={0} max={5} step={0.1} value={[minRating]} onValueChange={([v]) => { setMinRating(Math.round(v * 10) / 10); setPage(0); }} aria-label="Minimum professional rating" />
      <div className="flex gap-2"><Button size="sm" variant="outline" onClick={() => { setMinRating(4.2); setPage(0); }}>Reset to 4.2+</Button><Button size="sm" variant="ghost" onClick={() => { setMinRating(0); setPage(0); }}>Show everyone</Button></div></div>
    {!available.length && <p className="text-sm text-muted-foreground">No approved, open tasks available for assignment.</p>}
    {error && <p role="alert" className="text-sm text-destructive">{professionalWording(error)}</p>}
    {loading ? <p role="status" className="py-8 text-muted-foreground">Loading rated professionals…</p> : !error && !workers.length ? <p className="py-8 text-muted-foreground">No verified professionals at this rating. Lower the minimum to see more.</p> : <div className="grid gap-4 md:grid-cols-2">{workers.map(w => <article key={w.user_id} className="min-w-0 rounded-lg border border-border bg-card p-5">
      <div className="flex flex-wrap items-start justify-between gap-3"><h3 className="break-words font-semibold">{w.name}</h3><div className="flex items-center gap-2"><Badge variant="outline"><Star className="mr-1 h-3 w-3 text-primary" />{Number(w.rating_avg).toFixed(1)}</Badge><FavoriteWorkerButton workerId={w.user_id} name={w.name} /></div></div>
      {w.verified && <Badge className="mt-3"><ShieldCheck className="mr-1 h-3 w-3" />Identity verified</Badge>}
      <div className="mt-4 flex min-h-8 flex-wrap gap-2">{[...new Set([...w.work_categories, ...w.skills])].map(tag => <Badge key={tag} variant="outline" className="max-w-full whitespace-normal break-words">{tag}</Badge>)}</div>
      <Button className="mt-5" size="sm" disabled={!selectedId || busy !== null} onClick={() => void selectWorker(w.user_id)}>{busy === w.user_id ? <LoaderCircle className="animate-spin" /> : <Check />}Select {w.name}</Button>
    </article>)}</div>}
    {total > 25 && <div className="flex items-center justify-between gap-3"><Button variant="outline" disabled={page === 0} onClick={() => setPage(p => p - 1)}>Previous</Button><span className="text-sm">Page {page + 1} of {Math.ceil(total / 25)}</span><Button variant="outline" disabled={(page + 1) * 25 >= total} onClick={() => setPage(p => p + 1)}>Next</Button></div>}
  </section>;
}