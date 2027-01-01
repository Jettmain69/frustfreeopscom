import { professionalWording } from "@/lib/member-wording";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { LoaderCircle } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { toast } from "@/hooks/use-toast";
import type { Obligation } from "@/lib/account-settings";

type Request = { id: string; user_id: string; name: string | null; email: string | null; status: string; reason: string | null; requested_at: string; verified_at: string; reviewed_at: string | null; review_note: string | null; obligations: Obligation[] };
type Decision = "approved" | "rejected" | "completed";
const LABEL: Record<Decision, string> = { approved: "Approve", rejected: "Reject", completed: "Mark as closed" };
const HELP: Record<Decision, string> = { approved: "The account is hidden and paused. Nothing is erased by approving.", rejected: "The member keeps their account. They see your reason.", completed: "Record that the team has closed the account outside this screen. This only updates the request." };
const when = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" });

/** Verified account deletion requests. Any team member can read them; only super-admins decide. Approving hides the account; it never erases records. */
export function DeletionRequests({ canDecide }: { canDecide: boolean }) {
  const queryClient = useQueryClient();
  const [target, setTarget] = useState<{ request: Request; decision: Decision } | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const list = useQuery({ queryKey: ["admin-deletion-requests"], queryFn: async () => { const { data, error: failed } = await supabase.rpc("admin_deletion_requests"); if (failed) throw failed; return data as unknown as Request[]; } });
  const decide = async () => {
    if (!target) return;
    setBusy(true); setError("");
    const { error: failed } = await supabase.rpc("admin_review_deletion_request", { _id: target.request.id, _decision: target.decision, _note: note });
    setBusy(false);
    if (failed) { setError(failed.message); return; }
    setTarget(null); setNote("");
    await queryClient.invalidateQueries({ queryKey: ["admin-deletion-requests"] });
    toast({ title: "Deletion request updated" });
  };
  return <div className="pt-5">
    <h2 className="text-xl font-semibold">Account deletion requests</h2>
    <p className="mt-1 text-sm text-muted-foreground">Each request was confirmed with a code sent to the member's email. Payment, dispute and audit records are always kept.</p>
    {list.isError ? <p role="alert" className="mt-4 text-sm text-destructive">Requests could not be loaded.</p> : list.isLoading ? <LoaderCircle className="mt-4 animate-spin text-primary" aria-label="Loading requests" />
      : !list.data?.length ? <p className="mt-4 rounded-lg border border-dashed border-border p-5 text-sm text-muted-foreground">No deletion requests.</p>
      : <div className="mt-4 divide-y divide-border border-y border-border">{list.data.map(r => <article key={r.id} className="space-y-2 py-5 text-sm">
        <div className="flex flex-wrap items-start justify-between gap-3"><div className="min-w-0"><p className="break-words font-medium">{r.name ?? "Member"}</p><p className="break-all text-muted-foreground">{r.email}</p></div><Badge variant={r.status === "pending" ? "default" : "outline"} className="capitalize">{r.status}</Badge></div>
        <p className="text-muted-foreground">Requested {when.format(new Date(r.requested_at))}{r.reviewed_at ? ` · Decided ${when.format(new Date(r.reviewed_at))}` : ""}</p>
        {r.reason && <p className="break-words"><span className="text-muted-foreground">Reason: </span>{r.reason}</p>}
        {r.review_note && <p className="break-words"><span className="text-muted-foreground">Team note: </span>{r.review_note}</p>}
        {r.obligations.length > 0 && <ul className="list-disc space-y-1 pl-5 text-destructive">{r.obligations.map(o => <li key={o.code}>{o.message}</li>)}</ul>}
        {canDecide && <div className="flex flex-wrap gap-2 pt-1">
          {r.status === "pending" && <Button size="sm" disabled={r.obligations.length > 0} onClick={() => { setError(""); setNote(""); setTarget({ request: r, decision: "approved" }); }}>Approve</Button>}
          {(r.status === "pending" || r.status === "approved") && <Button size="sm" variant="outline" onClick={() => { setError(""); setNote(""); setTarget({ request: r, decision: "rejected" }); }}>Reject</Button>}
          {r.status === "approved" && <Button size="sm" variant="outline" onClick={() => { setError(""); setNote(""); setTarget({ request: r, decision: "completed" }); }}>Mark as closed</Button>}
        </div>}
      </article>)}</div>}
    {!canDecide && <p className="mt-3 text-sm text-muted-foreground">Only super-admins can decide these requests.</p>}
    <Dialog open={target !== null} onOpenChange={o => { if (!o && !busy) setTarget(null); }}>
      <DialogContent className="workspace-theme border-border bg-card text-card-foreground sm:max-w-md">
        <DialogHeader><DialogTitle>{target ? `${LABEL[target.decision]} this request?` : ""}</DialogTitle><DialogDescription>{target ? HELP[target.decision] : ""}</DialogDescription></DialogHeader>
        <div className="space-y-2"><Label htmlFor="deletion-note">{target?.decision === "rejected" ? "Reason shown to the member" : "Note (optional)"}</Label><Textarea id="deletion-note" rows={3} maxLength={1000} value={note} onChange={e => setNote(e.target.value)} /></div>
        {error && <p role="alert" className="text-sm text-destructive">{professionalWording(error)}</p>}
        <DialogFooter><Button variant="outline" disabled={busy} onClick={() => setTarget(null)}>Cancel</Button><Button disabled={busy} onClick={() => void decide()}>{busy && <LoaderCircle className="animate-spin" aria-hidden="true" />}{target ? LABEL[target.decision] : "Confirm"}</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  </div>;
}
