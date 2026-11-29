import { useQuery } from "@tanstack/react-query";
import { Link, useSearchParams } from "react-router-dom";
import { LoaderCircle, ShieldCheck, Star } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { AppLayout } from "@/components/app/AppLayout";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { formatLastSeen, isOnline } from "@/lib/presence";

type DirectoryWorker = { user_id: string; name: string; rating_avg: number; last_seen_at: string | null; verified: boolean; completed_count: number; rating_count: number };

export function PresenceDot({ lastSeen }: { lastSeen: string | null }) {
  const online = isOnline(lastSeen);
  return <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground"><span className={`h-2 w-2 rounded-full ${online ? "bg-primary" : "bg-muted-foreground/50"}`} aria-hidden="true" />{online ? "Online" : "Offline"} · {formatLastSeen(lastSeen)}</span>;
}

const Workers = () => {
  const [params, setParams] = useSearchParams();
  const sort = params.get("sort") === "completed" ? "completed" : "rating";
  const { data, isLoading, error } = useQuery({
    queryKey: ["worker-directory", sort],
    queryFn: async () => { const { data, error } = await supabase.rpc("worker_directory", { _sort: sort }); if (error) throw error; return data as unknown as DirectoryWorker[]; },
  });
  return (
    <AppLayout eyebrow="Directory" title="Workers" description="Browse worker profiles, ratings and completed tasks.">
      <div className="mb-5 flex items-center justify-end gap-3">
        <span className="text-sm text-muted-foreground">Sort by</span>
        <Select value={sort} onValueChange={v => setParams({ sort: v })}>
          <SelectTrigger className="w-48" aria-label="Sort workers"><SelectValue /></SelectTrigger>
          <SelectContent><SelectItem value="rating">Rating</SelectItem><SelectItem value="completed">Tasks completed</SelectItem></SelectContent>
        </Select>
      </div>
      {isLoading ? <LoaderCircle className="h-6 w-6 animate-spin text-primary" aria-label="Loading workers" />
        : error ? <p role="alert" className="text-sm text-destructive">Workers could not be loaded. Please refresh.</p>
        : !data?.length ? <p className="text-sm text-muted-foreground">No workers yet.</p>
        : <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{data.map(w => (
          <Link key={w.user_id} to={`/workers/${w.user_id}`} className="rounded-lg border border-border bg-card p-5 transition-colors hover:border-primary">
            <div className="flex items-start justify-between gap-2"><h2 className="truncate text-lg font-semibold">{w.name}</h2>{w.verified && <Badge className="shrink-0 gap-1"><ShieldCheck className="h-3 w-3" aria-hidden="true" />Verified</Badge>}</div>
            <div className="mt-2"><PresenceDot lastSeen={w.last_seen_at} /></div>
            <div className="mt-4 flex gap-6 text-sm">
              <span className="inline-flex items-center gap-1"><Star className="h-4 w-4 fill-primary text-primary" aria-hidden="true" />{Number(w.rating_avg).toFixed(1)} <span className="text-muted-foreground">({w.rating_count})</span></span>
              <span><strong>{w.completed_count}</strong> <span className="text-muted-foreground">tasks completed</span></span>
            </div>
          </Link>))}</div>}
    </AppLayout>
  );
};
export default Workers;
