import { useQuery } from "@tanstack/react-query";
import { CheckCircle2, Star } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { supabase } from "@/integrations/supabase/client";
import { ratingSummaryText } from "@/lib/ratings";
import { RatingForm } from "./RatingForm";

type Props = { taskId: string; title: string; workerId: string; clientId: string; onRated: () => void; onClose: () => void };
type ClientSummary = { name: string; rating_avg: number | null; rating_count: number };

/** The worker's end-of-task pop-up: the client's current rating, then the five star rows. Mirrors the client's "Work approved" pop-up. */
export function ClientRatingDialog({ taskId, title, workerId, clientId, onRated, onClose }: Props) {
  const rating = useQuery({
    queryKey: ["client-profile", clientId],
    queryFn: async () => { const { data, error } = await supabase.rpc("client_public_profile", { _client_id: clientId }); if (error) throw error; return data as unknown as ClientSummary; },
  });
  const summary = rating.data;
  return <Dialog open onOpenChange={open => { if (!open) onClose(); }}><DialogContent className="workspace-theme max-h-[90vh] overflow-y-auto border-border bg-card text-card-foreground sm:max-w-lg">
    <DialogHeader><DialogTitle className="flex items-center gap-2"><CheckCircle2 className="h-5 w-5 text-primary" aria-hidden="true" />Work approved</DialogTitle><DialogDescription>“{title}” is complete, and your net earnings have been credited to your wallet.</DialogDescription></DialogHeader>
    <div className="rounded-md border border-border p-4" aria-live="polite">
      <p className="text-xs uppercase text-muted-foreground">Client rating</p>
      {rating.isLoading ? <p role="status" className="mt-2 text-sm text-muted-foreground">Loading rating…</p>
        : rating.isError || !summary ? <p role="alert" className="mt-2 text-sm text-muted-foreground">The rating could not be loaded. You can see it on the client’s profile.</p>
        : <><p className="mt-2 flex items-center gap-2 text-2xl font-semibold"><Star className="h-5 w-5 fill-primary text-primary" aria-hidden="true" />{summary.rating_count > 0 && summary.rating_avg !== null ? Number(summary.rating_avg).toFixed(1) : 'No ratings yet'}</p>
          <p className="mt-1 text-sm text-muted-foreground">{summary.name} · {ratingSummaryText(summary.rating_count)}</p></>}
    </div>
    <RatingForm taskId={taskId} raterId={workerId} rateeId={clientId} rateeLabel="the client" ratedBy="worker" onDone={() => { onRated(); onClose(); }} />
    <div className="flex justify-end"><Button variant="outline" onClick={onClose}>Rate later</Button></div>
  </DialogContent></Dialog>;
}
