import { professionalWording } from "@/lib/member-wording";
import { useState } from "react";
import type { FormEvent } from "react";
import { Flag, LoaderCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/auth-context";
import { toast } from "@/hooks/use-toast";
import { REPORT_REASONS } from "@/lib/reports";

/** Clients report workers and workers report clients; the button is hidden when the other person holds the same role (also enforced by the database). */
export function ReportUserButton({ userId, userName, targetRole, taskId, size = "sm", label = "Report User", danger = false }: { userId: string; userName?: string; targetRole: "client" | "worker"; taskId?: string; size?: "sm" | "default"; label?: string; /** Red flag and text, for the report option on a client's ongoing task. */ danger?: boolean }) {
  const { user, role } = useAuth();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [description, setDescription] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  if (!user || user.id === userId || role === targetRole) return null;
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!reason) { setError("Choose a reason."); return; }
    setBusy(true); setError("");
    const { data, error: err } = await supabase.from("reports").insert({ reporter_id: user.id, reported_user_id: userId, task_id: taskId ?? null, reason, description: description.trim() }).select("report_code").maybeSingle();
    setBusy(false);
    if (err) { setError(/only report/i.test(err.message) ? "Clients can only report professionals, and professionals can only report clients." : "Your report could not be sent. Please try again."); return; }
    setOpen(false); setReason(""); setDescription("");
    toast({ title: "Report submitted", description: data?.report_code ? `Report ID ${data.report_code}. Our team will review it.` : "Our team will review it." });
  };
  return <>
    <Button type="button" variant={danger ? "outline" : "ghost"} size={size} className={danger ? "border-destructive/50 text-destructive hover:bg-destructive/10 hover:text-destructive" : "text-muted-foreground"} onClick={() => setOpen(true)}><Flag className="h-4 w-4" aria-hidden="true" />{label}</Button>
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="workspace-theme border-border bg-card text-card-foreground sm:max-w-lg">
        <DialogHeader><DialogTitle>Report {userName ?? "user"}</DialogTitle><DialogDescription>Reports are private and reviewed by our team.</DialogDescription></DialogHeader>
        <form onSubmit={submit} className="space-y-4">
          {error && <p role="alert" className="text-sm text-destructive">{professionalWording(error)}</p>}
          <div className="space-y-2"><Label htmlFor="report-reason">Reason</Label>
            <Select value={reason} onValueChange={setReason}><SelectTrigger id="report-reason"><SelectValue placeholder="Choose a reason" /></SelectTrigger>
              <SelectContent>{REPORT_REASONS.map(r => <SelectItem key={r.value} value={r.value}>{r.label}</SelectItem>)}</SelectContent></Select></div>
          <div className="space-y-2"><Label htmlFor="report-description">Description (optional)</Label><Textarea id="report-description" rows={5} maxLength={2000} value={description} onChange={e => setDescription(e.target.value)} /></div>
          <DialogFooter><Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancel</Button><Button type="submit" variant="destructive" disabled={busy}>{busy && <LoaderCircle className="animate-spin" />}Submit report</Button></DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  </>;
}
