import { professionalWording } from "@/lib/member-wording";
import { FALLBACK_REFRESH_MS } from "@/lib/refresh";
import { useState } from "react";
import type { FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Video } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { timestamp } from "@/lib/disputes";
import { isSecureLink } from "@/lib/links";

const key = (taskId: string) => ["task-recordings", taskId];

/** Meeting recordings kept with the task: either side adds a link (any https link); links are permanent. */
export function TaskRecordings({ taskId }: { taskId: string }) {
  const queryClient = useQueryClient();
  const [url, setUrl] = useState("");
  const [label, setLabel] = useState("");
  const [formError, setFormError] = useState("");
  const { data, isLoading, error } = useQuery({
    queryKey: key(taskId),
    refetchInterval: FALLBACK_REFRESH_MS,
    queryFn: async () => {
      const { data, error } = await supabase.from("task_recordings").select("*").eq("task_id", taskId).order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    },
  });
  const add = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.rpc("add_task_recording", { _task_id: taskId, _url: url.trim(), _label: label.trim() || null });
      if (error) throw new Error(error.message);
    },
    onSuccess: () => { setUrl(""); setLabel(""); setFormError(""); void queryClient.invalidateQueries({ queryKey: key(taskId) }); },
    onError: (e: Error) => setFormError(e.message),
  });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!isSecureLink(url.trim())) { setFormError("Enter a link that starts with https://"); return; }
    add.mutate();
  };
  return <section className="space-y-4" aria-label="Meeting recordings">
    <p className="text-sm text-muted-foreground">If you meet on any platform, record the meeting and add the recording link here. It stays with this task and helps settle a dispute if one comes up.</p>
    <form onSubmit={submit} className="space-y-3 rounded-md border border-border p-4">
      <div className="space-y-1"><Label htmlFor={`recording-url-${taskId}`}>Recording link</Label><Input id={`recording-url-${taskId}`} type="url" placeholder="https://…" maxLength={500} value={url} onChange={e => setUrl(e.target.value)} /></div>
      <div className="space-y-1"><Label htmlFor={`recording-label-${taskId}`}>Meeting title (optional)</Label><Input id={`recording-label-${taskId}`} maxLength={120} placeholder="Kick-off call, 5 Dec" value={label} onChange={e => setLabel(e.target.value)} /></div>
      {formError && <p role="alert" className="text-sm text-destructive">{professionalWording(formError)}</p>}
      <Button type="submit" size="sm" disabled={add.isPending || !url.trim()}><Video />{add.isPending ? "Adding…" : "Add recording"}</Button>
      <p className="text-xs text-muted-foreground">Any recording link works (Zoom, Google Meet, Loom, Drive…). Links cannot be removed once added.</p>
    </form>
    {isLoading ? <p role="status" className="text-sm text-muted-foreground">Loading recordings…</p>
      : error ? <p role="alert" className="text-sm text-destructive">Recordings could not be loaded. Close and reopen this task.</p>
      : !data?.length ? <p className="text-sm text-muted-foreground">No recordings added yet.</p>
      : <ul className="space-y-2">{data.map(r => <li key={r.id} className="rounded-md border border-border p-3 text-sm">
        <p className="font-medium">{r.label || "Meeting recording"}</p>
        {isSecureLink(r.url) && <a href={r.url} target="_blank" rel="noopener noreferrer" className="mt-1 block break-all text-primary underline">{r.url}</a>}
        <p className="mt-1 text-xs text-muted-foreground">Added by the {r.party} · <time dateTime={r.created_at}>{timestamp(r.created_at)}</time></p>
      </li>)}</ul>}
  </section>;
}
