import { useState } from "react";
import { Link } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { LoaderCircle, ShieldAlert } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { reasonLabel } from "@/lib/reports";
import { toast } from "@/hooks/use-toast";
import { AccessButton } from "./AccessButton";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DIRECT_MESSAGE_MAX, directMessageError } from "@/lib/direct-messages";

type Report = { id: string; report_code: string; reason: string; description: string; status: string; created_at: string; task_title: string | null; reporter_name: string | null; reporter_email: string | null; reported_name: string | null; reported_email: string | null; reported_user_id: string; reported_access_revoked: boolean; reporter_id: string; reporter_messaged: boolean; reported_messaged: boolean };

/** Sends one message, usually a warning, to the member who reported, the member who was reported, or both. Each lands in that member's private Messages. */
function MessageSides({ report, onDone }: { report: Report; onDone: () => void }) {
  const [open, setOpen] = useState(false);
  const [toReporter, setToReporter] = useState(true);
  const [toReported, setToReported] = useState(true);
  const [warning, setWarning] = useState(true);
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const send = async () => {
    const problem = !toReporter && !toReported ? "Choose who should receive the message." : directMessageError(body);
    if (problem) { toast({ variant: "destructive", title: problem }); return; }
    setBusy(true);
    const targets = [...(toReporter ? [report.reporter_id] : []), ...(toReported ? [report.reported_user_id] : [])];
    const results = await Promise.all(targets.map(id => supabase.rpc("send_direct_message", { _member_id: id, _body: body.trim(), _kind: warning ? "warning" : "message", _report_id: report.id })));
    setBusy(false);
    const failed = results.find(r => r.error);
    if (failed?.error) { toast({ variant: "destructive", title: "The message could not be sent to everyone", description: failed.error.message }); onDone(); return; }
    toast({ title: warning ? "Warning sent" : "Message sent", description: "It is in their Messages, with an alert in the menu." });
    setOpen(false); setBody(""); onDone();
  };
  return <>
    <Button size="sm" variant="outline" className="w-full" onClick={() => setOpen(true)}><ShieldAlert aria-hidden="true" />Message both sides</Button>
    <Dialog open={open} onOpenChange={v => { if (!busy) setOpen(v); }}>
      <DialogContent className="workspace-theme border-border bg-card text-card-foreground sm:max-w-lg">
        <DialogHeader><DialogTitle>Message about {report.report_code}</DialogTitle><DialogDescription>Each person receives it privately in their Messages. Neither sees what the other was sent.</DialogDescription></DialogHeader>
        <fieldset className="space-y-2"><legend className="mb-2 text-sm font-medium">Send to</legend>
          <div className="flex items-center gap-2"><Checkbox id={`to-reporter-${report.id}`} checked={toReporter} onCheckedChange={v => setToReporter(v === true)} /><Label htmlFor={`to-reporter-${report.id}`} className="font-normal">Who reported: {report.reporter_name || report.reporter_email}</Label></div>
          <div className="flex items-center gap-2"><Checkbox id={`to-reported-${report.id}`} checked={toReported} onCheckedChange={v => setToReported(v === true)} /><Label htmlFor={`to-reported-${report.id}`} className="font-normal">Who was reported: {report.reported_name || report.reported_email}</Label></div>
        </fieldset>
        <div className="space-y-2"><Label htmlFor={`report-message-${report.id}`}>Message</Label><Textarea id={`report-message-${report.id}`} rows={5} maxLength={DIRECT_MESSAGE_MAX} value={body} onChange={e => setBody(e.target.value)} placeholder="Explain what was reported and what you expect from now on." /></div>
        <div className="flex items-center gap-2"><Checkbox id={`report-warning-${report.id}`} checked={warning} onCheckedChange={v => setWarning(v === true)} /><Label htmlFor={`report-warning-${report.id}`} className="font-normal">Mark as a warning (also recorded in the Activity Log)</Label></div>
        <DialogFooter><Button variant="outline" disabled={busy} onClick={() => setOpen(false)}>Cancel</Button><Button disabled={busy} onClick={() => void send()}>{busy ? "Sending…" : "Send"}</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  </>;
}

export function AdminReports() {
  const qc = useQueryClient();
  const { data, isLoading, error } = useQuery({ queryKey: ["admin-reports"], queryFn: async () => { const { data, error } = await supabase.rpc("admin_report_list"); if (error) throw error; return data as unknown as Report[]; } });
  const setStatus = async (id: string, status: string) => {
    const { error } = await supabase.from("reports").update({ status }).eq("id", id);
    if (error) toast({ title: "Status could not be updated", variant: "destructive" }); else void qc.invalidateQueries({ queryKey: ["admin-reports"] });
  };
  if (isLoading) return <LoaderCircle className="mt-6 h-6 w-6 animate-spin text-primary" aria-label="Loading reports" />;
  if (error) return <p role="alert" className="mt-6 text-sm text-destructive">Reports could not be loaded.</p>;
  return <section className="pt-5"><h2 className="text-xl font-semibold">User reports ({data?.length ?? 0})</h2>
    {!data?.length ? <p className="mt-4 text-sm text-muted-foreground">No reports yet.</p> : <div className="mt-4 divide-y divide-border border-y border-border">{data.map(r => <article key={r.id} className="grid gap-3 py-4 md:grid-cols-[1fr_11rem]">
      <div className="min-w-0 space-y-1 text-sm">
        <div className="flex flex-wrap items-center gap-2"><span className="font-mono font-semibold">{r.report_code}</span><Badge variant="outline">{reasonLabel(r.reason)}</Badge><span className="text-xs text-muted-foreground">{new Date(r.created_at).toLocaleString()}</span></div>
        <p><span className="text-muted-foreground">Reported:</span> {r.reported_name} ({r.reported_email}) · <span className="text-muted-foreground">By:</span> {r.reporter_name} ({r.reporter_email})</p>
        {r.task_title && <p className="text-muted-foreground">Task: {r.task_title}</p>}
        <p className="whitespace-pre-wrap break-words">{r.description}</p>
        <p className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-1 text-xs">
          <Link to={`/messages?member=${r.reporter_id}`} className="font-medium text-primary hover:underline">Chat with the reporter</Link>{r.reporter_messaged && <Badge variant="secondary">Messaged</Badge>}
          <Link to={`/messages?member=${r.reported_user_id}`} className="font-medium text-primary hover:underline">Chat with the reported member</Link>{r.reported_messaged && <Badge variant="secondary">Messaged</Badge>}
        </p>
      </div>
      <div className="space-y-2">
        <Select value={r.status} onValueChange={v => void setStatus(r.id, v)}><SelectTrigger aria-label={`Status for ${r.report_code}`}><SelectValue /></SelectTrigger><SelectContent><SelectItem value="open">Open</SelectItem><SelectItem value="reviewing">Reviewing</SelectItem><SelectItem value="closed">Closed</SelectItem></SelectContent></Select>
        <MessageSides report={r} onDone={() => void qc.invalidateQueries({ queryKey: ["admin-reports"] })} />
        {r.reported_access_revoked && <Badge variant="destructive">Access revoked</Badge>}
        <AccessButton userId={r.reported_user_id} label={r.reported_name || r.reported_email || "this member"} revoked={r.reported_access_revoked} onDone={() => void qc.invalidateQueries({ queryKey: ["admin-reports"] })} />
      </div>
    </article>)}</div>}
  </section>;
}
