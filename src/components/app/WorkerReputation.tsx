import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { LoaderCircle, Star } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Badge } from "@/components/ui/badge";
import { TaskStatusBadge } from "@/components/tasks/TaskStatusBadge";
import { money } from "@/lib/currency";
import type { Tables } from "@/integrations/supabase/types";

export type WorkerHistory = { id: string; title: string; category: string; price: number; status: string; started_at: string; score: number | null; comment: string | null };

export const useWorkerProfile = (workerId?: string) => useQuery({
  queryKey: ["worker-profile", workerId], enabled: !!workerId,
  queryFn: async () => {
    if (!workerId) throw new Error('Worker is required');
    const { data, error } = await supabase.rpc("worker_public_profile", { _worker_id: workerId });
    if (error) throw error;
    return data as unknown as { user_id: string; name: string; rating_avg: number; rehire_percent: number | null; last_seen_at: string | null; verified: boolean; joined_at: string; history: WorkerHistory[]; avatar_url: string | null; bio: string | null; portfolio_url: string | null; years_experience: number | null; work_categories: string[]; skills: string[] };
  },
});

export function WorkerReputation({ workerId, own }: { workerId: string; own?: boolean }) {
  const { data, isLoading, error } = useWorkerProfile(workerId);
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
          <ul className="mt-4 overflow-hidden rounded-lg border border-border">{data.history.map(h => (
            <li key={h.id} className="flex flex-wrap items-center justify-between gap-3 border-b border-border p-4 last:border-0">
              <div className="min-w-0"><p className="font-medium">{h.title}</p><p className="text-xs text-muted-foreground">{h.category} · {money(h.price)}</p></div>
              <div className="flex items-center gap-3">
                <span className="text-sm">{h.score ? <span className="inline-flex items-center gap-1"><Star className="h-3.5 w-3.5 fill-primary text-primary" aria-hidden="true" />{h.score}/5</span> : <span className="text-muted-foreground">Not rated</span>}</span>
                {h.status === "released" ? <Badge variant="outline">Incomplete</Badge> : <TaskStatusBadge status={h.status as Tables<"tasks">["status"]} />}
              </div>
            </li>))}</ul>)}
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
