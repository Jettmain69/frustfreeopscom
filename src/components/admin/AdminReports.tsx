import { useQuery, useQueryClient } from "@tanstack/react-query";
import { LoaderCircle } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { reasonLabel } from "@/lib/reports";
import { toast } from "@/hooks/use-toast";
import { AccessButton } from "./AccessButton";

type Report = { id: string; report_code: string; reason: string; description: string; status: string; created_at: string; task_title: string | null; reporter_name: string | null; reporter_email: string | null; reported_name: string | null; reported_email: string | null; reported_user_id: string; reported_access_revoked: boolean };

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
      </div>
      <div className="space-y-2">
        <Select value={r.status} onValueChange={v => void setStatus(r.id, v)}><SelectTrigger aria-label={`Status for ${r.report_code}`}><SelectValue /></SelectTrigger><SelectContent><SelectItem value="open">Open</SelectItem><SelectItem value="reviewing">Reviewing</SelectItem><SelectItem value="closed">Closed</SelectItem></SelectContent></Select>
        {r.reported_access_revoked && <Badge variant="destructive">Access revoked</Badge>}
        <AccessButton userId={r.reported_user_id} label={r.reported_name || r.reported_email || "this member"} revoked={r.reported_access_revoked} onDone={() => void qc.invalidateQueries({ queryKey: ["admin-reports"] })} />
      </div>
    </article>)}</div>}
  </section>;
}
