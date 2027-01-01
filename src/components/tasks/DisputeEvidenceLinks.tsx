import { professionalWording } from "@/lib/member-wording";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { FileText, LoaderCircle, Paperclip } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "@/hooks/use-toast";
import { LINK_SHARING_REMINDER, isSecureLink } from "@/lib/links";
import { UPLOAD_LIMIT_LABEL, openTaskFile, uploadTaskFile } from "@/lib/task-files";

/** Uploads one file as evidence on a disputed task (add_dispute_evidence_file); returns an error message or null. */
export async function addEvidenceFile(taskId: string, file: File): Promise<string | null> {
  const uploaded = await uploadTaskFile(taskId, "evidence", file);
  if ("error" in uploaded) return uploaded.error;
  const { error } = await supabase.rpc("add_dispute_evidence_file", { _task_id: taskId, _path: uploaded.path, _name: file.name });
  return error ? error.message : null;
}

/** Evidence both sides add to a dispute: links and files (screenshots, photos, documents). Staff see the same list read-only. */
export function DisputeEvidenceLinks({ taskId, canAdd }: { taskId: string; canAdd: boolean }) {
  const qc = useQueryClient();
  const [url, setUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const { data } = useQuery({ queryKey: ["dispute-evidence", taskId], queryFn: async () => { const { data, error } = await supabase.from("dispute_evidence_links").select("id, party, url, file_path, file_name, created_at").eq("task_id", taskId).order("created_at"); if (error) throw error; return data; } });
  const refresh = () => void qc.invalidateQueries({ queryKey: ["dispute-evidence", taskId] });
  const add = async () => {
    if (!isSecureLink(url)) { setError("Paste a link that starts with https://"); return; }
    setBusy(true); setError("");
    const { error: e } = await supabase.rpc("add_dispute_evidence", { _task_id: taskId, _url: url.trim() });
    setBusy(false);
    if (e) { setError(e.message); return; }
    setUrl(""); refresh();
  };
  const attach = async (file: File | undefined) => {
    if (!file) return;
    setBusy(true); setError("");
    const failed = await addEvidenceFile(taskId, file);
    setBusy(false);
    if (failed) setError(failed); else refresh();
  };
  return <div className="mt-4 space-y-2 text-left text-sm">
    <p className="font-medium">Dispute evidence</p>
    {!data?.length ? <p className="text-xs text-muted-foreground">No evidence added yet.</p> : <ul className="space-y-1">{data.map(l => <li key={l.id} className="break-all"><span className="text-xs uppercase text-muted-foreground">{l.party}: </span>
      {l.file_path
        ? <Button type="button" variant="link" size="sm" className="h-auto max-w-full p-0" onClick={() => void openTaskFile(l.file_path!).then(ok => { if (!ok) toast({ variant: "destructive", title: "File could not be opened" }); })}><FileText className="h-3.5 w-3.5 shrink-0" aria-hidden="true" /><span className="truncate">{l.file_name || "Open file"}</span></Button>
        : <a href={l.url} target="_blank" rel="noopener noreferrer" className="text-primary underline">{l.url}</a>}
    </li>)}</ul>}
    {canAdd && <div className="space-y-2">
      <div className="flex gap-2"><Input type="url" placeholder="https://…" aria-label="Evidence link" value={url} onChange={e => setUrl(e.target.value)} /><Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => void add()}>{busy && <LoaderCircle className="animate-spin" />}Add</Button></div>
      <div className="flex flex-wrap items-center gap-2">
        <input id={`evidence-file-${taskId}`} type="file" className="sr-only" disabled={busy} onChange={e => { void attach(e.target.files?.[0]); e.target.value = ""; }} />
        <Button type="button" size="sm" variant="outline" disabled={busy} asChild><label htmlFor={`evidence-file-${taskId}`} className="cursor-pointer"><Paperclip className="h-4 w-4" aria-hidden="true" />Attach a file</label></Button>
        <span className="text-xs text-muted-foreground">Screenshots, photos or documents, up to {UPLOAD_LIMIT_LABEL}.</span>
      </div>
      <p className="text-xs text-muted-foreground">{LINK_SHARING_REMINDER}.</p>
      {error && <p role="alert" className="text-xs text-destructive">{professionalWording(error)}</p>}
    </div>}
  </div>;
}
