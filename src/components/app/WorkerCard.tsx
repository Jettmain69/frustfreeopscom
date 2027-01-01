import { QUICK_REFRESH_MS } from "@/lib/refresh";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { Heart, LoaderCircle, ShieldCheck, Star } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatLastSeen, isOnline } from "@/lib/presence";
import { useFavoriteWorkers } from "@/hooks/use-favorite-workers";
import { cn } from "@/lib/utils";
import { FoundingBadge } from "@/components/FoundingBadge";

export type DirectoryWorker = { user_id: string; name: string; rating_avg: number; last_seen_at: string | null; verified: boolean; completed_count: number; rating_count: number; work_categories: string[]; skills: string[]; bio: string | null; years_experience: number | null };

export const useWorkerDirectory = (sort: "rating" | "completed" = "rating", enabled = true) => useQuery({
  queryKey: ["worker-directory", sort], enabled,
  queryFn: async () => { const { data, error } = await supabase.rpc("worker_directory", { _sort: sort }); if (error) throw error; return data as unknown as DirectoryWorker[]; },
  refetchInterval: QUICK_REFRESH_MS,
});

export function PresenceDot({ lastSeen }: { lastSeen: string | null }) {
  const online = isOnline(lastSeen);
  return <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground"><span className={`h-2 w-2 rounded-full ${online ? "bg-primary" : "bg-muted-foreground/50"}`} aria-hidden="true" />{online ? "Online" : "Offline"} · {formatLastSeen(lastSeen)}</span>;
}

/** The heart that saves a worker to the client's Favourites. Only clients see it. */
export function FavoriteWorkerButton({ workerId, name, withLabel, className }: { workerId: string; name: string; withLabel?: boolean; className?: string }) {
  const { enabled, userId, ids, busyId, setFavorite } = useFavoriteWorkers();
  if (!enabled || userId === workerId) return null;
  const saved = ids.has(workerId);
  return (
    <Button type="button" size={withLabel ? "sm" : "icon"} variant="outline" className={cn(!withLabel && "h-9 w-9 shrink-0", className)} disabled={busyId === workerId} aria-pressed={saved}
      aria-label={saved ? `Remove ${name} from Favourites` : `Save ${name} to Favourites`} title={saved ? "Remove from Favourites" : "Save to Favourites"}
      onClick={() => setFavorite(workerId, !saved, name)}>
      <Heart className={cn("h-4 w-4", saved && "fill-primary text-primary")} aria-hidden="true" />{withLabel && (saved ? "Saved" : "Save to Favourites")}
    </Button>
  );
}

export function WorkerCard({ worker: w }: { worker: DirectoryWorker }) {
  return (
    <article className="relative">
      <Link to={`/workers/${w.user_id}`} className="block h-full rounded-lg border border-border bg-card p-5 transition-colors hover:border-primary">
        <div className="flex items-start justify-between gap-2"><h2 className="truncate text-lg font-semibold">{w.name}</h2>{w.verified && <Badge className="shrink-0 gap-1"><ShieldCheck className="h-3 w-3" aria-hidden="true" />Verified</Badge>}</div>
        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1"><PresenceDot lastSeen={w.last_seen_at} /><FoundingBadge userId={w.user_id} /></div>
        {w.bio && <p className="mt-3 line-clamp-2 text-sm text-muted-foreground">{w.bio}</p>}
        {w.years_experience != null && <p className="mt-2 text-xs text-muted-foreground">{w.years_experience} {w.years_experience === 1 ? "year" : "years"} of experience</p>}
        {(w.skills ?? []).length > 0 && <div className="mt-3 flex flex-wrap gap-1.5">{w.skills.slice(0, 4).map(s => <Badge key={s} variant="outline">{s}</Badge>)}{w.skills.length > 4 && <Badge variant="outline">+{w.skills.length - 4}</Badge>}</div>}
        <div className="mt-4 flex flex-wrap gap-x-6 gap-y-1 pr-12 text-sm">
          <span className="inline-flex items-center gap-1"><Star className="h-4 w-4 fill-primary text-primary" aria-hidden="true" />{Number(w.rating_avg).toFixed(1)} <span className="text-muted-foreground">({w.rating_count})</span></span>
          <span><strong>{w.completed_count}</strong> <span className="text-muted-foreground">tasks completed</span></span>
        </div>
      </Link>
      <FavoriteWorkerButton workerId={w.user_id} name={w.name} className="absolute bottom-4 right-4" />
    </article>
  );
}

/** The client's Favourites section: every saved worker, most recently saved first. */
export function FavoriteWorkers() {
  const { ids, order, loading, failed } = useFavoriteWorkers();
  const directory = useWorkerDirectory("rating");
  const byId = new Map((directory.data ?? []).map(w => [w.user_id, w]));
  const saved = order.map(id => byId.get(id)).filter((w): w is DirectoryWorker => Boolean(w));
  return (
    <section className="space-y-5 pt-6" aria-labelledby="favorite-workers-heading">
      <div><h2 id="favorite-workers-heading" className="text-xl font-semibold">Favourites</h2><p className="mt-1 text-sm text-muted-foreground">Professionals you saved with the heart on their card or profile.</p></div>
      {loading || directory.isLoading ? <LoaderCircle className="h-6 w-6 animate-spin text-primary" aria-label="Loading favourites" />
        : failed || directory.isError ? <p role="alert" className="text-sm text-destructive">Your favourites could not be loaded. Please refresh.</p>
        : !ids.size ? <div className="rounded-lg border border-dashed border-border p-8 text-center"><p className="font-medium">No favourite professionals yet</p><p className="mt-1 text-sm text-muted-foreground">Tap the heart on a professional to keep them here.</p><Button asChild className="mt-4" variant="outline"><Link to="/dashboard?tab=activity">View interested professionals</Link></Button></div>
        : <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{saved.map(w => <WorkerCard key={w.user_id} worker={w} />)}</div>}
    </section>
  );
}
