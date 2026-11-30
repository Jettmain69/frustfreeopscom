import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { LoaderCircle } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { DRIVE_SHARING_REMINDER, isDriveLink } from "@/lib/drive";

export function DisputeEvidenceLinks({ taskId, canAdd }: { taskId: string; canAdd: boolean }) {
  const qc = useQueryClient();
  const [url, setUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const { data } = useQuery({ queryKey: ["dispute-evidence", taskId], queryFn: async () => { const { data, error } = await supabase.from("dispute_evidence_links").select("id, party, url, created_at").eq("task_id", taskId).order("created_at"); if (error) throw error; return data; } });
  const add = async () => {
    if (!isDriveLink(url)) { setError("Paste a Google Drive link (https://drive.google.com/…)."); return; }
    setBusy(true); setError("");
    const { error: e } = await supabase.rpc("add_dispute_evidence", { _task_id: taskId, _url: url.trim() });
    setBusy(false);
    if (e) { setError(e.message); return; }
    setUrl(""); void qc.invalidateQueries({ queryKey: ["dispute-evidence", taskId] });
  };
  return <div className="mt-4 space-y-2 text-left text-sm">
    <p className="font-medium">Dispute evidence</p>
    {!data?.length ? <p className="text-xs text-muted-foreground">No evidence links yet.</p> : <ul className="space-y-1">{data.map(l => <li key={l.id} className="break-all"><span className="text-xs uppercase text-muted-foreground">{l.party}: </span><a href={l.url} target="_blank" rel="noopener noreferrer" className="text-primary underline">{l.url}</a></li>)}</ul>}
    {canAdd && <div className="space-y-1">
      <div className="flex gap-2"><Input type="url" placeholder="https://drive.google.com/…" aria-label="Evidence (Google Drive link)" value={url} onChange={e => setUrl(e.target.value)} /><Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => void add()}>{busy && <LoaderCircle className="animate-spin" />}Add</Button></div>
      <p className="text-xs text-muted-foreground">{DRIVE_SHARING_REMINDER}.</p>
      {error && <p role="alert" className="text-xs text-destructive">{error}</p>}
    </div>}
  </div>;
}
