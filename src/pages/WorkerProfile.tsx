import { useQuery } from "@tanstack/react-query";
import { Link, Navigate, useParams } from "react-router-dom";
import { LoaderCircle, ShieldCheck, Star } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/auth-context";
import { AppLayout } from "@/components/app/AppLayout";
import { Badge } from "@/components/ui/badge";
import { TaskStatusBadge } from "@/components/tasks/TaskStatusBadge";
import { money } from "@/lib/currency";
import { PresenceDot } from "./Workers";
import type { Tables } from "@/integrations/supabase/types";

type History = { id: string; title: string; category: string; price: number; status: string; started_at: string; score: number | null; comment: string | null };
type WorkerProfileData = { user_id: string; name: string; rating_avg: number; last_seen_at: string | null; verified: boolean; joined_at: string; history: History[] };

const WorkerProfile = () => {
  const { id } = useParams();
  const { data, isLoading, error } = useQuery({
    queryKey: ["worker-profile", id], enabled: !!id,
    queryFn: async () => { const { data, error } = await supabase.rpc("worker_public_profile", { _worker_id: id! }); if (error) throw error; return data as unknown as WorkerProfileData; },
  });
  const completed = data?.history.filter(h => h.status === "approved" || h.status === "resolved").length ?? 0;
  return (
    <AppLayout eyebrow="Worker profile" title={data?.name ?? "Worker"}>
      <Link to="/workers" className="text-sm text-primary hover:underline">← All workers</Link>
      {isLoading ? <LoaderCircle className="mt-6 h-6 w-6 animate-spin text-primary" aria-label="Loading profile" />
        : error || !data ? <p role="alert" className="mt-6 text-sm text-destructive">This worker profile could not be found.</p>
        : <>
          <div className="mt-5 flex flex-wrap items-center gap-6 rounded-lg border border-border bg-card p-5">
            <PresenceDot lastSeen={data.last_seen_at} />
            <span className="inline-flex items-center gap-1 text-sm"><Star className="h-4 w-4 fill-primary text-primary" aria-hidden="true" />{Number(data.rating_avg).toFixed(1)} average rating</span>
            <span className="text-sm"><strong>{completed}</strong> tasks completed</span>
            {data.verified && <Badge className="gap-1"><ShieldCheck className="h-3 w-3" aria-hidden="true" />Identity verified</Badge>}
          </div>
          <h2 className="mt-8 text-xl font-semibold">Task history</h2>
          {!data.history.length ? <p className="mt-3 text-sm text-muted-foreground">No tasks yet.</p> : (
            <ul className="mt-4 overflow-hidden rounded-lg border border-border">{data.history.map(h => (
              <li key={h.id} className="border-b border-border p-4 last:border-0">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-medium">{h.title}</span>
                  <div className="flex items-center gap-2"><span className="text-sm text-muted-foreground">{money(h.price)}</span>
                    {h.status === "released" ? <Badge variant="outline">Released</Badge> : <TaskStatusBadge status={h.status as Tables<"tasks">["status"]} />}</div>
                </div>
                <p className="mt-1 text-sm">{h.score ? <span className="inline-flex items-center gap-1"><Star className="h-3.5 w-3.5 fill-primary text-primary" aria-hidden="true" />{h.score}/5</span> : <span className="text-muted-foreground">Not rated</span>}</p>
                {h.comment && <p className="mt-1 text-sm italic text-muted-foreground">“{h.comment}”</p>}
              </li>))}</ul>)}
        </>}
    </AppLayout>
  );
};
export default WorkerProfile;

export const MyProfile = () => {
  const { user, role, loading } = useAuth();
  if (loading) return null;
  if (!user) return <Navigate to="/auth" replace />;
  return <Navigate to={role === "worker" ? `/workers/${user.id}` : "/settings"} replace />;
};
