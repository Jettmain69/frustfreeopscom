import { useState } from "react";
import type { FormEvent } from "react";
import { Flag, LoaderCircle } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "@/hooks/use-toast";
import { workerDisputeReasonError } from "@/lib/disputes";
import { LINK_SHARING_REMINDER, isSecureLink } from "@/lib/links";

/** The worker's side of "Dispute": a required reason and an optional evidence link, saved by worker_raise_dispute. */
export function WorkerDisputeButton({ taskId, taskTitle, onDone, size = "sm" }: { taskId: string; taskTitle: string; onDone?: () => void; size?: "sm" | "default" }) {
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [evidence, setEvidence] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const problem = workerDisputeReasonError(reason);
    if (problem) { setError(problem); return; }
    const link = evidence.trim();
    if (link && !isSecureLink(link)) { setError("Evidence must be a link that starts with https://"); return; }
    setBusy(true); setError("");
    const { error: failed } = await supabase.rpc("worker_raise_dispute", { _task_id: taskId, _reason: reason.trim() });
    if (failed) { setBusy(false); setError(failed.message || "The dispute could not be raised. Refresh and try again."); return; }
    const evidenceFailed = link ? (await supabase.rpc("add_dispute_evidence", { _task_id: taskId, _url: link })).error : null;
    setBusy(false); setOpen(false); setReason(""); setEvidence("");
    void queryClient.invalidateQueries({ queryKey: ["task-details", taskId] });
    void queryClient.invalidateQueries({ queryKey: ["dispute-evidence", taskId] });
    toast(evidenceFailed
      ? { variant: "destructive", title: "Dispute raised, but the evidence link wasn't saved", description: "Add it again from the task details." }
      : { title: "Dispute raised", description: "Our team will review it and the client has been told." });
    onDone?.();
  };
  return <>
    <Button type="button" size={size} variant="outline" className="border-destructive/50 text-destructive hover:bg-destructive/10 hover:text-destructive" onClick={() => { setError(""); setOpen(true); }}><Flag aria-hidden="true" />Raise a Dispute</Button>
    <Dialog open={open} onOpenChange={next => { if (!busy) setOpen(next); }}>
      <DialogContent className="workspace-theme border-border bg-card text-card-foreground sm:max-w-lg">
        <DialogHeader><DialogTitle>Raise a dispute</DialogTitle><DialogDescription>Tell us what went wrong with “{taskTitle}”. The task is paused and our team reviews it with the chat and any evidence from both sides.</DialogDescription></DialogHeader>
        <form onSubmit={submit} className="space-y-4" noValidate>
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          <div className="space-y-2"><Label htmlFor={`worker-dispute-reason-${taskId}`}>Reason</Label><Textarea id={`worker-dispute-reason-${taskId}`} rows={4} maxLength={2000} value={reason} onChange={e => setReason(e.target.value)} /></div>
          <div className="space-y-2"><Label htmlFor={`worker-dispute-evidence-${taskId}`}>Evidence link (optional)</Label><Input id={`worker-dispute-evidence-${taskId}`} type="url" placeholder="https://…" value={evidence} onChange={e => setEvidence(e.target.value)} /><p className="text-xs text-muted-foreground">{LINK_SHARING_REMINDER}.</p></div>
          <DialogFooter><Button type="button" variant="outline" disabled={busy} onClick={() => setOpen(false)}>Cancel</Button><Button type="submit" variant="destructive" disabled={busy}>{busy && <LoaderCircle className="animate-spin" aria-hidden="true" />}Raise dispute</Button></DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  </>;
}
