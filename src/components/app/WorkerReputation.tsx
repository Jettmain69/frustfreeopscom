import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { LoaderCircle, Star } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Badge } from "@/components/ui/badge";
import { money } from "@/lib/currency";
import { formatHours } from "@/lib/hourly";
import { workerHistoryState } from "@/lib/worker-history";

export type WorkerHistory = { id: string; title: string; category: string; price: number; status: string; started_at: string; score: number | null; comment: string | null; description?: string; tags?: string[] | null; deadline?: string | null; finished_at?: string | null; cancelled_at?: string | null; pricing_type?: string; hourly_rate?: number | null; max_hours?: number | null; hours_worked?: number | null };

export const useWorkerProfile = (workerId?: string, own = false) => useQuery({
  queryKey: [own ? "my-worker-history" : "worker-profile", workerId], enabled: !!workerId,
  queryFn: async () => {
    if (!workerId) throw new Error('Professional is required');
    const { data, error } = own ? await supabase.rpc("my_worker_task_history") : await supabase.rpc("worker_public_profile", { _worker_id: workerId });
    if (error) throw error;
    return data as unknown as { user_id: string; name: string; rating_avg: number; rehire_percent: number | null; last_seen_at: string | null; verified: boolean; joined_at: string; history: WorkerHistory[]; avatar_url: string | null; bio: string | null; portfolio_url: string | null; years_experience: number | null; work_categories: string[]; skills: string[] };
  },
});

export function WorkerReputation({ workerId, own }: { workerId: string; own?: boolean }) {
  const { data, isLoading, error } = useWorkerProfile(workerId, own);
  if (isLoading) return <LoaderCircle className="h-6 w-6 animate-spin text-primary" aria-label="Loading task history" />;
  if (error || !data) return <p role="alert" className="text-sm text-destructive">Task history could not be loaded.</p>;
  const avg = data.history.some(h => h.score !== null) ? Number(data.rating_avg) : null;
  const reviews = data.history.filter(h => h.comment?.trim());
  const completed = data.history.filter(h => h.status === "approved" || h.status === "resolved").length;
  return (
    <section aria-labelledby="reputation-heading" className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-lg border border-border bg-card p-5"><p className="text-xs uppercase text-muted-foreground">Overall rating</p><p className="mt-2 inline-flex items-center gap-2 text-2xl font-semibold"><Star className="h-5 w-5 fill-primary text-primary" aria-hidden="true" />{avg === null ? "No ratings" : avg.toFixed(1)}</p>{data.rehire_percent != null && <p className="mt-2 text-sm font-medium text-primary">{data.rehire_percent}% would rehire</p>}</div>
        <div className="rounded-lg border border-border bg-card p-5"><p className="text-xs uppercase text-muted-foreground">Tasks attempted</p><p className="mt-2 text-2xl font-semibold">{data.history.length}</p></div>
        <div className="rounded-lg border border-border bg-card p-5"><p className="text-xs uppercase text-muted-foreground">Tasks completed</p><p className="mt-2 text-2xl font-semibold">{completed}</p></div>
      </div>
      <div>
        <h2 id="reputation-heading" className="text-xl font-semibold">{own ? "My task history" : "Task history"}</h2>
        {!data.history.length ? <p className="mt-3 text-sm text-muted-foreground">No tasks yet.</p> : (
          <ul className="mt-4 grid gap-4">{data.history.map(h => {
            const state = workerHistoryState(h.status);
            return <li key={h.id} className="min-w-0 rounded-lg border border-border bg-card p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0 flex-1"><h3 className="break-words font-semibold">{h.title}</h3><p className="mt-1 text-sm text-muted-foreground">{h.category}</p></div>
                <Badge variant={state === 'ongoing' ? 'default' : 'outline'}>{state === 'closed' ? 'Closed' : state === 'completed' ? 'Completed' : 'Ongoing'}</Badge>
              </div>
              {own && h.description && <p className="mt-4 whitespace-pre-wrap break-words text-sm leading-6 text-muted-foreground">{h.description}</p>}
              {own && Boolean(h.tags?.length) && <div className="mt-3 flex flex-wrap gap-2">{h.tags?.map(tag => <Badge key={tag} variant="outline">{tag}</Badge>)}</div>}
              <dl className="mt-4 grid grid-cols-2 gap-4 border-y border-border py-3 text-sm sm:grid-cols-3">
                <div><dt className="text-xs text-muted-foreground">{h.pricing_type === 'hourly' ? 'Hourly rate' : 'Project price'}</dt><dd className="mt-1 font-medium tabular-nums">{h.pricing_type === 'hourly' ? `${money(Number(h.hourly_rate))}/hr` : money(h.price)}</dd></div>
                <div><dt className="text-xs text-muted-foreground">Work started</dt><dd className="mt-1">{new Date(h.started_at).toLocaleDateString()}</dd></div>
                {own && <div><dt className="text-xs text-muted-foreground">Deadline</dt><dd className="mt-1">{h.deadline ? new Date(h.deadline).toLocaleDateString() : 'No deadline'}</dd></div>}
                {own && h.finished_at && <div><dt className="text-xs text-muted-foreground">Earnings released</dt><dd className="mt-1">{new Date(h.finished_at).toLocaleDateString()}</dd></div>}
                {own && h.cancelled_at && <div><dt className="text-xs text-muted-foreground">Cancelled</dt><dd className="mt-1">{new Date(h.cancelled_at).toLocaleDateString()}</dd></div>}
                {own && h.pricing_type === 'hourly' && h.hours_worked != null && <div><dt className="text-xs text-muted-foreground">Hours reported</dt><dd className="mt-1">{formatHours(Number(h.hours_worked))}</dd></div>}
                {own && h.pricing_type === 'hourly' && h.max_hours != null && <div><dt className="text-xs text-muted-foreground">Maximum hours</dt><dd className="mt-1">{formatHours(Number(h.max_hours))}</dd></div>}
              </dl>
              {state === 'closed' && <p className="mt-3 text-sm text-muted-foreground">This assignment has ended. No work is pending for you on this assignment.</p>}
              {state === 'ongoing' && h.status === 'submitted' && <p className="mt-3 text-sm text-muted-foreground">Submitted — awaiting client approval.</p>}
              <div className="mt-3 text-sm">{h.score != null ? <span className="inline-flex items-center gap-1"><Star className="h-3.5 w-3.5 fill-primary text-primary" aria-hidden="true" />{h.score}/5</span> : <span className="text-muted-foreground">Not rated</span>}</div>
              {own && h.comment?.trim() && <p className="mt-2 whitespace-pre-wrap break-words text-sm italic">“{h.comment}”</p>}
            </li>;
          })}</ul>)}
      </div>
      <div>
        <h2 className="text-xl font-semibold">Client reviews</h2>
        {!reviews.length ? <p className="mt-3 text-sm text-muted-foreground">No written reviews yet.</p> : (
          <ul className="mt-4 space-y-3">{reviews.map(r => (
            <li key={r.id} className="rounded-lg border border-border bg-card p-4"><p className="text-sm italic">“{r.comment}”</p><p className="mt-2 text-xs text-muted-foreground">{r.title} · {r.score}/5</p></li>))}</ul>)}
      </div>
      {own && <Link to={`/workers/${workerId}`} className="text-sm text-primary hover:underline">View my public profile →</Link>}
    </section>
  );
}
