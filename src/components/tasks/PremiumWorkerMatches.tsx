import { professionalWording } from "@/lib/member-wording";
import { useEffect, useState } from 'react';
import { Check, LoaderCircle, ShieldCheck, Star, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { supabase } from '@/integrations/supabase/client';
import type { Tables } from '@/integrations/supabase/types';

type Match = { user_id: string; name: string; rating_avg: number; verified: boolean; payout_verified: boolean; matched_tags: string[] };
export function PremiumWorkerMatches({ taskId, onSelected }: { taskId: string; onSelected: (task: Tables<'tasks'>) => Promise<void> }) {
  const [workers, setWorkers] = useState<Match[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [refresh, setRefresh] = useState(0);
  useEffect(() => {
    let active = true;
    setLoading(true);
    void supabase.rpc('premium_task_workers', { _task_id: taskId }).then(({ data, error: e }) => {
      if (!active) return;
      if (e) setError('Matching professionals could not be loaded. Try again.');
      else { setWorkers(data ?? []); setError(''); }
      setLoading(false);
    });
    return () => { active = false; };
  }, [taskId, refresh]);
  const select = async (workerId: string) => {
    if (busy) return;
    setBusy(workerId); setError('');
    const { data, error: e } = await supabase.rpc('select_premium_worker', { _task_id: taskId, _worker_id: workerId });
    if (e || !data) { setError(e?.message ?? 'Professional could not be selected. Refresh and try again.'); setBusy(null); return; }
    await onSelected(data);
  };
  return <section className="border-t border-border pt-5 sm:col-span-2">
    <div className="flex items-center justify-between gap-3"><h3 className="font-semibold">Matching professionals</h3><Button type="button" variant="ghost" size="icon" title="Refresh matches" aria-label="Refresh matches" onClick={() => setRefresh(n => n + 1)}><RefreshCw className="h-4 w-4" /></Button></div>
    <p className="mt-1 text-xs text-muted-foreground">Selection is final. The work timer starts immediately.</p>
    {error && <p role="alert" className="mt-3 text-sm text-destructive">{professionalWording(error)}</p>}
    {loading ? <p role="status" className="py-4 text-sm text-muted-foreground">Finding matching professionals…</p> : !error && !workers.length ? <p className="py-4 text-sm text-muted-foreground">No matching professionals yet.</p> : <div className="mt-3 divide-y divide-border">{workers.map(w => <div key={w.user_id} className="flex flex-wrap items-center justify-between gap-3 py-3">
      <div className="min-w-0 space-y-2"><p className="break-words text-sm font-medium">{w.name}</p><div className="flex flex-wrap gap-2"><Badge variant="outline"><Star className="mr-1 h-3 w-3 text-primary" />{Number(w.rating_avg).toFixed(1)}</Badge>{w.verified && <Badge><ShieldCheck className="mr-1 h-3 w-3" />Verified</Badge>}{w.matched_tags.map(tag => <Badge key={tag} variant="outline">{tag}</Badge>)}</div>{!w.payout_verified && <p className="text-xs text-muted-foreground">Payout verification pending</p>}</div>
      <Button size="sm" disabled={busy !== null} onClick={() => void select(w.user_id)}>{busy === w.user_id ? <LoaderCircle className="animate-spin" /> : <Check />}Select<span className="sr-only"> {w.name}</span></Button>
    </div>)}</div>}
  </section>;
}