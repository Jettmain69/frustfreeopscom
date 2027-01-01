import { FoundingBadge } from "@/components/FoundingBadge";
import { PreferredWorkerProfileButton } from "@/components/client-tools/PreferredWorkerProfileButton";
import { useQuery } from "@tanstack/react-query";
import { Link, Navigate, useLocation, useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, LoaderCircle, ShieldCheck, Star } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/auth-context";
import { AppLayout } from "@/components/app/AppLayout";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { TaskStatusBadge } from "@/components/tasks/TaskStatusBadge";
import { money } from "@/lib/currency";
import { FavoriteWorkerButton, PresenceDot } from "@/components/app/WorkerCard";
import { WorkerReputation } from "@/components/app/WorkerReputation";
import { ReportUserButton } from "@/components/app/ReportUserButton";
import { UserAvatar } from "@/components/app/UserAvatar";
import { BlockUserButton } from "@/components/settings/BlockUserButton";
import { WorkerCompletionTracker } from "@/components/app/ProfileCompletion";

type History = { id: string; title: string; category: string; price: number; status: string; started_at: string; score: number | null; comment: string | null };
type WorkerProfileData = { user_id: string; name: string; rating_avg: number; last_seen_at: string | null; verified: boolean; joined_at: string; history: History[]; avatar_url?: string | null; bio: string | null; portfolio_url: string | null; years_experience: number | null; work_categories: string[]; skills: string[]; history_hidden?: boolean };

const WorkerProfile = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const { role: viewerRole, teamRole, user, profile } = useAuth();
  const { data, isLoading, error } = useQuery({
    queryKey: ["worker-profile", id], enabled: !!id,
    queryFn: async () => { if (!id) throw new Error('Professional is required'); const { data, error } = await supabase.rpc("worker_public_profile", { _worker_id: id }); if (error) throw error; return data as unknown as WorkerProfileData; },
  });
  const completed = data?.history.filter(h => h.status === "approved" || h.status === "resolved").length ?? 0;
  return (
    <AppLayout eyebrow="Professional profile" title={data?.name ?? "Professional"}>
      {/* Back returns to the screen the profile was opened from (a client deciding on a worker lands back in My Tasks → Activity); opened on its own it falls back to Activity, or the directory for staff. */}
      {(viewerRole !== "worker" || teamRole) && <Button variant="ghost" size="sm" asChild><Link to={teamRole ? "/workers" : "/dashboard?tab=activity"} onClick={e => { if (location.key !== "default") { e.preventDefault(); navigate(-1); } }}><ArrowLeft aria-hidden="true" />{location.key === "default" && teamRole ? "Professionals" : "Back"}</Link></Button>}
      {isLoading ? <LoaderCircle className="mt-6 h-6 w-6 animate-spin text-primary" aria-label="Loading profile" />
        : error || !data ? <p role="alert" className="mt-6 text-sm text-destructive">{/not available/i.test((error as Error | null)?.message ?? "") ? "This profile is not available to you. The member may have restricted who can see it." : "This professional profile could not be found."}</p>
        : <>
          <div className="mt-5 flex flex-wrap items-center gap-6 rounded-lg border border-border bg-card p-5">
            <UserAvatar name={data.name} path={data.avatar_url} className="h-16 w-16" fallbackClassName="text-lg" />
            <PresenceDot lastSeen={data.last_seen_at} />
            <span className="inline-flex items-center gap-1 text-sm"><Star className="h-4 w-4 fill-primary text-primary" aria-hidden="true" />{Number(data.rating_avg).toFixed(1)} average rating</span>
            {!data.history_hidden && <span className="text-sm"><strong>{completed}</strong> tasks completed</span>}
            {data.verified && <Badge className="gap-1"><ShieldCheck className="h-3 w-3" aria-hidden="true" />Identity verified</Badge>}
            <FoundingBadge userId={data.user_id} />
            {data.years_experience != null && <span className="text-sm"><strong>{data.years_experience}</strong> {data.years_experience === 1 ? "year" : "years"} of experience</span>}
            <span className="ml-auto flex flex-wrap items-center gap-2"><FavoriteWorkerButton workerId={data.user_id} name={data.name} withLabel /><PreferredWorkerProfileButton workerId={data.user_id} name={data.name} /><ReportUserButton userId={data.user_id} userName={data.name} targetRole="worker" /><BlockUserButton userId={data.user_id} name={data.name} onBlocked={() => navigate(-1)} /></span>
          </div>
          {user?.id === data.user_id && <WorkerCompletionTracker profile={profile} className="mt-5" />}
          <section className="mt-5 rounded-lg border border-border bg-card p-5" aria-labelledby="about-worker">
            <h2 id="about-worker" className="text-lg font-semibold">About</h2>
            <p className="mt-2 whitespace-pre-wrap text-sm text-muted-foreground">{data.bio || "This professional hasn't added a bio yet."}</p>
            {data.portfolio_url && /^https?:\/\//i.test(data.portfolio_url) && <a href={data.portfolio_url} target="_blank" rel="noopener noreferrer" className="mt-3 inline-block break-all text-sm font-medium text-primary underline">View portfolio</a>}
            {[...new Set([...(data.work_categories ?? []), ...(data.skills ?? [])])].length > 0 && <div className="mt-4 flex flex-wrap gap-2">{[...new Set([...(data.work_categories ?? []), ...(data.skills ?? [])])].map(t => <Badge key={t} variant="outline">{t}</Badge>)}</div>}
          </section>
          <div className="mt-8"><WorkerReputation workerId={data.user_id} /></div>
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
