import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { LoaderCircle, ShieldCheck, Star } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Badge } from "@/components/ui/badge";
import { FoundingBadge } from "@/components/FoundingBadge";
import { UserAvatar } from "@/components/app/UserAvatar";

type Summary = { user_id: string; name: string; rating_avg: number; verified: boolean; history: { status: string }[]; avatar_url?: string | null; bio: string | null; years_experience: number | null; work_categories: string[]; skills: string[] };

/** A worker's public profile in short, embedded where a client decides on or works with that worker. Shares the profile page's query. */
export function WorkerProfileSummary({ workerId, label }: { workerId: string; label: string }) {
  const { data, isLoading, error } = useQuery({
    queryKey: ["worker-profile", workerId],
    queryFn: async () => { const { data, error } = await supabase.rpc("worker_public_profile", { _worker_id: workerId }); if (error) throw error; return data as unknown as Summary; },
  });
  if (isLoading) return <div className="flex items-center gap-2 rounded-md border border-border p-4 text-sm text-muted-foreground"><LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />Loading professional profile</div>;
  if (error || !data) return <p className="rounded-md border border-border p-4 text-sm text-muted-foreground">This professional's profile could not be loaded.</p>;
  const completed = (data.history ?? []).filter(h => h.status === "approved" || h.status === "resolved").length;
  const tags = [...new Set([...(data.work_categories ?? []), ...(data.skills ?? [])])];
  return <section aria-label={`${label}: ${data.name}`} className="rounded-md border border-border p-4">
    <p className="text-xs uppercase text-muted-foreground">{label}</p>
    <div className="mt-2 flex flex-wrap items-center gap-3">
      <UserAvatar name={data.name} path={data.avatar_url} className="h-12 w-12" />
      <div className="min-w-0">
        <p className="break-words font-semibold">{data.name}</p>
        <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
          <span className="inline-flex items-center gap-1"><Star className="h-3.5 w-3.5 fill-primary text-primary" aria-hidden="true" />{Number(data.rating_avg).toFixed(1)}</span>
          <span>{completed} {completed === 1 ? "task" : "tasks"} completed</span>
          {data.years_experience != null && <span>{data.years_experience} {data.years_experience === 1 ? "year" : "years"} of experience</span>}
        </p>
      </div>
      {data.verified && <Badge className="gap-1"><ShieldCheck className="h-3 w-3" aria-hidden="true" />Identity verified</Badge>}
      <FoundingBadge userId={data.user_id} />
    </div>
    <p className="mt-3 line-clamp-4 whitespace-pre-wrap break-words text-sm text-muted-foreground">{data.bio || "This professional hasn't added a bio yet."}</p>
    {tags.length > 0 && <div className="mt-3 flex flex-wrap gap-2">{tags.slice(0, 12).map(t => <Badge key={t} variant="outline">{t}</Badge>)}</div>}
    <Link to={`/workers/${data.user_id}`} className="mt-3 inline-block text-sm font-medium text-primary underline-offset-4 hover:underline">Open full profile</Link>
  </section>;
}
