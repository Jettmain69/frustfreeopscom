import { useQuery } from "@tanstack/react-query";
import { Link, useSearchParams } from "react-router-dom";
import { LoaderCircle, ShieldCheck, Star } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { AppLayout } from "@/components/app/AppLayout";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { formatLastSeen, isOnline } from "@/lib/presence";
import { Input } from "@/components/ui/input";
import { TASK_CATEGORIES } from "@/lib/tasks";

type DirectoryWorker = { user_id: string; name: string; rating_avg: number; last_seen_at: string | null; verified: boolean; completed_count: number; rating_count: number; work_categories: string[]; skills: string[]; bio: string | null; years_experience: number | null };

export function PresenceDot({ lastSeen }: { lastSeen: string | null }) {
  const online = isOnline(lastSeen);
  return <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground"><span className={`h-2 w-2 rounded-full ${online ? "bg-primary" : "bg-muted-foreground/50"}`} aria-hidden="true" />{online ? "Online" : "Offline"} · {formatLastSeen(lastSeen)}</span>;
}

const Workers = () => {
  const [params, setParams] = useSearchParams();
  const sort = params.get("sort") === "completed" ? "completed" : "rating";
  const q = params.get("q") ?? "";
  const category = params.get("category") ?? "all";
  const minRating = params.get("min") ?? "0";
  const setParam = (key: string, value: string, empty: string) => { const next = new URLSearchParams(params); if (!value || value === empty) next.delete(key); else next.set(key, value); setParams(next, { replace: true }); };
  const { data, isLoading, error } = useQuery({
    queryKey: ["worker-directory", sort],
    queryFn: async () => { const { data, error } = await supabase.rpc("worker_directory", { _sort: sort }); if (error) throw error; return data as unknown as DirectoryWorker[]; },
    refetchInterval: 60_000,
  });
  const term = q.trim().toLowerCase();
  const shown = (data ?? []).filter(w => {
    const tags = [...(w.work_categories ?? []), ...(w.skills ?? [])];
    if (category !== "all" && !tags.some(t => t.toLowerCase() === category.toLowerCase())) return false;
    if (Number(w.rating_avg) < Number(minRating)) return false;
    return !term || [w.name, w.bio ?? "", ...tags].some(v => v.toLowerCase().includes(term));
  });
  return (
    <AppLayout eyebrow="Directory" title="Workers" description="Browse worker profiles, ratings and completed tasks.">
      <div className="mb-5 flex flex-wrap items-center gap-3">
        <Input className="min-w-56 flex-1" type="search" placeholder="Search name, category or skill" aria-label="Search workers" value={q} onChange={e => setParam("q", e.target.value, "")} />
        <Select value={category} onValueChange={v => setParam("category", v, "all")}>
          <SelectTrigger className="w-48" aria-label="Filter by category"><SelectValue /></SelectTrigger>
          <SelectContent><SelectItem value="all">All categories</SelectItem>{TASK_CATEGORIES.map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent>
        </Select>
        <Select value={minRating} onValueChange={v => setParam("min", v, "0")}>
          <SelectTrigger className="w-40" aria-label="Minimum rating"><SelectValue /></SelectTrigger>
          <SelectContent><SelectItem value="0">Any rating</SelectItem>{["3", "4", "4.2", "4.5"].map(r => <SelectItem key={r} value={r}>{r}+ stars</SelectItem>)}</SelectContent>
        </Select>
        <Select value={sort} onValueChange={v => setParam("sort", v, "rating")}>
          <SelectTrigger className="w-48" aria-label="Sort workers"><SelectValue /></SelectTrigger>
          <SelectContent><SelectItem value="rating">Rating</SelectItem><SelectItem value="completed">Tasks completed</SelectItem></SelectContent>
        </Select>
      </div>
      {isLoading ? <LoaderCircle className="h-6 w-6 animate-spin text-primary" aria-label="Loading workers" />
        : error ? <p role="alert" className="text-sm text-destructive">Workers could not be loaded. Please refresh.</p>
        : !data?.length ? <p className="text-sm text-muted-foreground">No workers yet.</p>
        : !shown.length ? <p className="text-sm text-muted-foreground">No workers match these filters.</p>
        : <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{shown.map(w => (
          <Link key={w.user_id} to={`/workers/${w.user_id}`} className="rounded-lg border border-border bg-card p-5 transition-colors hover:border-primary">
            <div className="flex items-start justify-between gap-2"><h2 className="truncate text-lg font-semibold">{w.name}</h2>{w.verified && <Badge className="shrink-0 gap-1"><ShieldCheck className="h-3 w-3" aria-hidden="true" />Verified</Badge>}</div>
            <div className="mt-2"><PresenceDot lastSeen={w.last_seen_at} /></div>
            {w.bio && <p className="mt-3 line-clamp-2 text-sm text-muted-foreground">{w.bio}</p>}
            {w.years_experience != null && <p className="mt-2 text-xs text-muted-foreground">{w.years_experience} {w.years_experience === 1 ? "year" : "years"} of experience</p>}
            {(w.skills ?? []).length > 0 && <div className="mt-3 flex flex-wrap gap-1.5">{w.skills.slice(0, 4).map(s => <Badge key={s} variant="outline">{s}</Badge>)}{w.skills.length > 4 && <Badge variant="outline">+{w.skills.length - 4}</Badge>}</div>}
            <div className="mt-4 flex gap-6 text-sm">
              <span className="inline-flex items-center gap-1"><Star className="h-4 w-4 fill-primary text-primary" aria-hidden="true" />{Number(w.rating_avg).toFixed(1)} <span className="text-muted-foreground">({w.rating_count})</span></span>
              <span><strong>{w.completed_count}</strong> <span className="text-muted-foreground">tasks completed</span></span>
            </div>
          </Link>))}</div>}
    </AppLayout>
  );
};
export default Workers;
