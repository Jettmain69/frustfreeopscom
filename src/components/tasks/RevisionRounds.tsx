import { FALLBACK_REFRESH_MS } from "@/lib/refresh";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { supabase } from "@/integrations/supabase/client";
import { timestamp } from "@/lib/disputes";
import { isSecureLink } from "@/lib/links";
import { canOfferRevision, canRequestRevision, revisionStatusLabel } from "@/lib/revisions";

export const revisionRoundsKey = (taskId: string) => ["revision-rounds", taskId];

/** Every revision round of one task, newest first; polled so both sides see status changes. */
export const useRevisionRounds = (taskId: string) => useQuery({
  queryKey: revisionRoundsKey(taskId),
  refetchInterval: FALLBACK_REFRESH_MS,
  queryFn: async () => {
    const { data, error } = await supabase.from("revision_rounds").select("*").eq("task_id", taskId).order("created_at", { ascending: false });
    if (error) throw error;
    return data;
  },
});

/** The Revision Round tab: the client requests, the worker responds, the client approves or declines. */
export function RevisionRounds({ taskId, taskStatus, isClient, onChanged }: { taskId: string; taskStatus: string; isClient: boolean; onChanged?: () => void }) {
  const queryClient = useQueryClient();
  const { data, isLoading, error } = useRevisionRounds(taskId);
  const rounds = data ?? [];
  const [note, setNote] = useState("");
  const [url, setUrl] = useState("");
  const [formError, setFormError] = useState("");
  const action = useMutation({
    mutationFn: async (run: () => PromiseLike<{ error: { message: string } | null }>) => { const { error: failed } = await run(); if (failed) throw new Error(failed.message); },
    onSuccess: () => { setNote(""); setUrl(""); setFormError(""); onChanged?.(); },
    onError: (e: Error) => setFormError(e.message),
    onSettled: () => { void queryClient.invalidateQueries({ queryKey: revisionRoundsKey(taskId) }); void queryClient.invalidateQueries({ queryKey: ["notifications"] }); },
  });
  const busy = action.isPending;
  const current = rounds[0];
  const respond = (roundId: string) => {
    const link = url.trim();
    if (link && !isSecureLink(link)) { setFormError("Links must start with https://"); return; }
    action.mutate(() => supabase.rpc("respond_revision_round", { _round_id: roundId, _note: note, _url: link || null }));
  };
  const offer = () => {
    const link = url.trim();
    if (link && !isSecureLink(link)) { setFormError("Links must start with https://"); return; }
    action.mutate(() => supabase.rpc("offer_revision_round", { _task_id: taskId, _note: note, _url: link || undefined }));
  };
  const decide = (roundId: string, approve: boolean) => action.mutate(() => supabase.rpc("close_revision_round", { _round_id: roundId, _approve: approve, _note: note.trim() || null }));

  if (isLoading) return <p role="status" className="text-sm text-muted-foreground">Loading revision rounds…</p>;
  if (error) return <p role="alert" className="text-sm text-destructive">Revision rounds could not be loaded. Close and reopen this task.</p>;
  return <section className="space-y-4" aria-label="Revision Round">
    <div className="rounded-md border border-border bg-muted/40 p-3">
      <p className="text-xs uppercase text-muted-foreground">Current status</p>
      <p className="mt-1 text-sm font-semibold" aria-live="polite">{current ? revisionStatusLabel(current.status, isClient) : isClient ? "No revision requested yet" : "No revision round yet"}</p>
    </div>

    {canRequestRevision(taskStatus, rounds, isClient) && <div className="space-y-2 rounded-md border border-border p-4">
      <Label htmlFor={`revision-request-${taskId}`}>What needs to change?</Label>
      <Textarea id={`revision-request-${taskId}`} rows={3} maxLength={2000} value={note} onChange={e => setNote(e.target.value)} />
      <Button size="sm" disabled={busy || !note.trim()} onClick={() => action.mutate(() => supabase.rpc("request_revision_round", { _task_id: taskId, _note: note }))}>{busy ? "Sending…" : "Request revision"}</Button>
      <p className="text-xs text-muted-foreground">The worker is notified and responds here.</p>
    </div>}

    {canOfferRevision(taskStatus, rounds, isClient) && <div className="space-y-2 rounded-md border border-border p-4">
      <Label htmlFor={`revision-offer-${taskId}`}>Offer a revision</Label>
      <Textarea id={`revision-offer-${taskId}`} rows={3} maxLength={2000} placeholder="What you would like to change or improve" value={note} onChange={e => setNote(e.target.value)} />
      <Label htmlFor={`revision-offer-link-${taskId}`}>Link to the revised work (optional)</Label>
      <Input id={`revision-offer-link-${taskId}`} type="url" placeholder="https://…" value={url} onChange={e => setUrl(e.target.value)} />
      <Button size="sm" disabled={busy || !note.trim()} onClick={offer}>{busy ? "Sending…" : "Offer revision"}</Button>
      <p className="text-xs text-muted-foreground">The client is notified and approves or declines it here.</p>
    </div>}

    {!isClient && current?.status === "requested" && <div className="space-y-2 rounded-md border border-primary/40 p-4">
      <Label htmlFor={`revision-response-${taskId}`}>Your response</Label>
      <Textarea id={`revision-response-${taskId}`} rows={3} maxLength={2000} placeholder="What you changed, or why you can't make this change" value={note} onChange={e => setNote(e.target.value)} />
      <Label htmlFor={`revision-link-${taskId}`}>Link to the revised work (optional)</Label>
      <Input id={`revision-link-${taskId}`} type="url" placeholder="https://…" value={url} onChange={e => setUrl(e.target.value)} />
      <Button size="sm" disabled={busy || !note.trim()} onClick={() => respond(current.id)}>{busy ? "Sending…" : "Send response"}</Button>
    </div>}

    {isClient && current?.status === "responded" && <div className="space-y-2 rounded-md border border-primary/40 p-4">
      <Label htmlFor={`revision-decision-${taskId}`}>Note for the worker (optional)</Label>
      <Textarea id={`revision-decision-${taskId}`} rows={2} maxLength={2000} value={note} onChange={e => setNote(e.target.value)} />
      <div className="flex flex-wrap gap-2">
        <Button size="sm" disabled={busy} onClick={() => decide(current.id, true)}>Approve revision</Button>
        <Button size="sm" variant="outline" disabled={busy} onClick={() => decide(current.id, false)}>Decline revision</Button>
      </div>
    </div>}

    {formError && <p role="alert" className="text-sm text-destructive">{formError}</p>}

    {rounds.length > 0 && <ol className="space-y-3">
      {rounds.map((round, index) => <li key={round.id} className="space-y-2 rounded-md border border-border p-4 text-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="font-semibold">Round {rounds.length - index}</p>
          <Badge variant={round.status === "approved" ? "default" : round.status === "declined" ? "destructive" : "outline"}>{revisionStatusLabel(round.status, isClient)}</Badge>
        </div>
        {round.initiated_by !== "worker" && <div><p className="text-xs text-muted-foreground">Client asked · <time dateTime={round.created_at}>{timestamp(round.created_at)}</time></p><p className="mt-1 whitespace-pre-wrap break-words">{round.request_note}</p></div>}
        {round.response_note && <div className={round.initiated_by === "worker" ? "" : "border-t border-border pt-2"}><p className="text-xs text-muted-foreground">{round.initiated_by === "worker" ? "Worker offered" : "Worker responded"}{round.responded_at && <> · <time dateTime={round.responded_at}>{timestamp(round.responded_at)}</time></>}</p><p className="mt-1 whitespace-pre-wrap break-words">{round.response_note}</p>
          {round.response_url && isSecureLink(round.response_url) && <a href={round.response_url} target="_blank" rel="noopener noreferrer" className="mt-1 block break-all text-primary underline">{round.response_url}</a>}</div>}
        {round.decided_at && <div className="border-t border-border pt-2"><p className="text-xs text-muted-foreground">Client {round.status === "approved" ? "approved" : "declined"} · <time dateTime={round.decided_at}>{timestamp(round.decided_at)}</time></p>{round.decision_note && <p className="mt-1 whitespace-pre-wrap break-words">{round.decision_note}</p>}</div>}
      </li>)}
    </ol>}
  </section>;
}
