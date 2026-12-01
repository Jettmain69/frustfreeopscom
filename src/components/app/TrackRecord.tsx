import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { LoaderCircle, Star } from "lucide-react";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/auth-context";
import { money } from "@/lib/currency";

type Recent = { id: string; title: string; category: string; price: number; finished_at: string | null };
type Record_ = { role: "worker" | "client"; completed_count: number; recent: Recent[]; lifetime_earnings?: number; rating_avg?: number; rating_count?: number; factors?: Record<string, number | null> | null; posted_count?: number; total_spent?: number };

const FACTORS: [string, string][] = [["quality_of_work", "Quality of work"], ["timely_delivery", "Timely delivery"], ["communication", "Communication"], ["professionalism_reliability", "Professionalism"], ["technical_competence", "Technical skill"]];
const Stat = ({ label, value }: { label: string; value: string }) => <div className="rounded-md border border-border p-4"><dt className="text-xs text-muted-foreground">{label}</dt><dd className="mt-1 text-2xl font-semibold tabular-nums">{value}</dd></div>;

export function TrackRecord() {
  const { user } = useAuth();
  const { data, isLoading, error } = useQuery({
    queryKey: ["track-record", user?.id],
    enabled: Boolean(user),
    queryFn: async () => { const { data, error } = await supabase.rpc("my_track_record"); if (error) throw error; return data as unknown as Record_; },
  });
  return <section className="mt-8 border-y border-border py-6" aria-labelledby="track-record-heading">
    <h2 id="track-record-heading" className="text-xl font-semibold">Personal track record</h2>
    {isLoading ? <LoaderCircle className="mt-4 animate-spin text-primary" aria-label="Loading track record" />
      : error || !data ? <p role="alert" className="mt-4 text-sm text-destructive">Your track record could not be loaded. Please refresh.</p>
      : <>
        {data.role === "worker" ? <>
          <dl className="mt-4 grid gap-3 sm:grid-cols-3">
            <Stat label="Completed tasks" value={String(data.completed_count)} />
            <Stat label="Lifetime earnings" value={money(Number(data.lifetime_earnings ?? 0))} />
            <Stat label={`Rating (${data.rating_count ?? 0} ${data.rating_count === 1 ? "review" : "reviews"})`} value={data.rating_count ? `${Number(data.rating_avg).toFixed(1)} / 5` : "No ratings yet"} />
          </dl>
          {Boolean(data.rating_count) && data.factors && <ul className="mt-4 grid gap-2 text-sm sm:grid-cols-2">{FACTORS.map(([key, label]) => <li key={key} className="flex items-center justify-between gap-3 rounded-md bg-muted px-3 py-2"><span>{label}</span><span className="inline-flex items-center gap-1 font-medium tabular-nums"><Star className="h-3.5 w-3.5 fill-primary text-primary" aria-hidden="true" />{data.factors?.[key] != null ? Number(data.factors[key]).toFixed(1) : "–"}</span></li>)}</ul>}
        </> : <dl className="mt-4 grid gap-3 sm:grid-cols-3">
          <Stat label="Tasks posted" value={String(data.posted_count ?? 0)} />
          <Stat label="Completed tasks" value={String(data.completed_count)} />
          <Stat label="Total spent" value={money(Number(data.total_spent ?? 0))} />
        </dl>}
        <h3 className="mt-6 text-sm font-semibold">Past work</h3>
        {data.recent.length ? <ul className="mt-2 divide-y divide-border text-sm">{data.recent.map(t => <li key={t.id} className="flex flex-wrap items-center justify-between gap-2 py-2"><span className="min-w-0 break-words">{t.title} <span className="text-muted-foreground">· {t.category}</span></span><span className="tabular-nums text-muted-foreground">{money(Number(t.price))}{t.finished_at ? ` · ${new Date(t.finished_at).toLocaleDateString()}` : ""}</span></li>)}</ul>
          : <p className="mt-2 text-sm text-muted-foreground">No completed tasks yet.</p>}
        {data.role === "worker" && user && <Button asChild variant="outline" className="mt-4"><Link to={`/workers/${user.id}`}>View my public profile</Link></Button>}
      </>}
  </section>;
}
