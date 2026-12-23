import { BlockAccount } from "./MemberPanels";
import { FoundingBadge } from "@/components/FoundingBadge";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { LoaderCircle, ShieldCheck, Star, UserRound } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { supabase } from "@/integrations/supabase/client";
import { ReportUserButton } from "@/components/app/ReportUserButton";
import { UserAvatar } from "@/components/app/UserAvatar";
import { CompletionRing } from "@/components/app/ProfileCompletion";
import { clientProfileCompletion } from "@/lib/client-profile";

type ClientProfile = { user_id: string; name: string; avatar_url: string | null; country: string | null; joined_at: string; business_name: string | null; industry?: string | null; business_description?: string | null; typical_needs: string | null; verified: boolean; tasks_posted: number; tasks_completed: number; rating_avg: number | null; rating_count: number };

const countryName = (code?: string | null) => { if (!code) return null; try { return new Intl.DisplayNames(undefined, { type: "region" }).of(code) ?? code; } catch { return code; } };
const Row = ({ label, value }: { label: string; value?: string | null }) => <div className="flex flex-wrap justify-between gap-3 py-2.5 text-sm"><dt className="text-muted-foreground">{label}</dt><dd className="max-w-[65%] break-words text-right font-medium">{value || "Not added"}</dd></div>;

/** Opens the client's profile for a worker on their task (client_public_profile checks the assignment) and holds "Report Client". */
export function ClientProfileButton({ clientId, taskId, size = "sm" }: { clientId: string; taskId?: string; size?: "sm" | "default" }) {
  const [open, setOpen] = useState(false);
  const { data, isLoading, error } = useQuery({
    queryKey: ["client-profile", clientId], enabled: open,
    queryFn: async () => { const { data, error } = await supabase.rpc("client_public_profile", { _client_id: clientId }); if (error) throw error; return data as unknown as ClientProfile; },
  });
  return <>
    <Button type="button" size={size} variant="outline" onClick={() => setOpen(true)}><UserRound aria-hidden="true" />View client profile</Button>
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="workspace-theme max-h-[90vh] overflow-y-auto border-border bg-card text-card-foreground sm:max-w-lg">
        <DialogHeader><DialogTitle>{data?.name ?? "Client profile"}</DialogTitle><DialogDescription>The client who posted your task.</DialogDescription></DialogHeader>
        {isLoading ? <LoaderCircle className="h-6 w-6 animate-spin text-primary" aria-label="Loading profile" />
          : error || !data ? <p role="alert" className="text-sm text-destructive">This client's profile could not be opened.</p>
          : <>
            <div className="flex flex-wrap items-center gap-4">
              <UserAvatar name={data.name} path={data.avatar_url} className="h-16 w-16" fallbackClassName="text-lg" />
              <span className="inline-flex items-center gap-2 text-xs text-muted-foreground"><CompletionRing percent={clientProfileCompletion(data).percent} />Profile completion</span>
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="outline" className="gap-1"><Star className="h-3 w-3 fill-primary text-primary" aria-hidden="true" />{data.rating_count > 0 && data.rating_avg !== null ? `${Number(data.rating_avg).toFixed(1)} from ${data.rating_count} worker ${data.rating_count === 1 ? "rating" : "ratings"}` : "No ratings yet"}</Badge>
                {data.verified && <Badge className="gap-1"><ShieldCheck className="h-3 w-3" aria-hidden="true" />Identity verified</Badge>}
                <FoundingBadge userId={data.user_id} />
              </div>
            </div>
            <dl className="divide-y divide-border border-y border-border">
              <Row label="Business" value={data.business_name} />
              <Row label="Industry" value={data.industry} />
              <Row label="Business description" value={data.business_description} />
              <Row label="Typical outsourcing requirements" value={data.typical_needs} />
              <Row label="Country" value={countryName(data.country)} />
              <Row label="Member since" value={new Date(data.joined_at).toLocaleDateString(undefined, { year: "numeric", month: "long", day: "numeric" })} />
              <Row label="Tasks posted" value={String(data.tasks_posted)} />
              <Row label="Tasks completed" value={String(data.tasks_completed)} />
            </dl>
            <div><BlockAccount id={data.user_id}/> <ReportUserButton userId={data.user_id} userName={data.name} targetRole="client" taskId={taskId} label="Report Client" /></div>
          </>}
      </DialogContent>
    </Dialog>
  </>;
}
