import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { CurrencyInput } from "@/components/ui/currency-input";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { supabase } from "@/integrations/supabase/client";
import { money } from "@/lib/currency";
import { timestamp } from "@/lib/disputes";
import { REOPEN_SCOPE_MAX, REOPEN_SCOPE_MIN, canRequestReopen, reopenIsActive, reopenPriceError, reopenStatusLabel, reopenTurn, type ReopenRequest } from "@/lib/reopen";

const key = (taskId: string) => ["task-reopen", taskId];

/** Every request for more updates on one task, newest first; polled so both sides see offers arrive. */
export const useReopenRequests = (taskId: string) => useQuery({
  queryKey: key(taskId),
  refetchInterval: 10_000,
  queryFn: async () => {
    const { data, error } = await supabase.from("task_reopen_requests").select("*").eq("task_id", taskId).order("created_at", { ascending: false });
    if (error) throw error;
    return data as unknown as ReopenRequest[];
  },
});

/** "More updates" tab: the client describes new work for the same worker, the worker names a price, both negotiate, the client pays. */
export function TaskReopen({ taskId, taskStatus, userId, isClient }: { taskId: string; taskStatus: string; userId: string; isClient: boolean }) {
  const queryClient = useQueryClient();
  const [, setParams] = useSearchParams();
  const { data, isLoading, error } = useReopenRequests(taskId);
  const current = data?.[0];
  const offers = useQuery({
    queryKey: ["task-reopen-offers", current?.id],
    enabled: Boolean(current),
    refetchInterval: 10_000,
    queryFn: async () => {
      const { data, error } = await supabase.from("task_reopen_offers").select("*").eq("request_id", current!.id).order("created_at", { ascending: true });
      if (error) throw error;
      return data;
    },
  });
  const [scope, setScope] = useState("");
  const [price, setPrice] = useState("");
  const [note, setNote] = useState("");
  const [deadline, setDeadline] = useState("");
  const [formError, setFormError] = useState("");
  const action = useMutation({
    mutationFn: async (run: () => PromiseLike<{ data: unknown; error: { message: string } | null }>) => { const { data, error: failed } = await run(); if (failed) throw new Error(failed.message); return data; },
    onSuccess: () => { setScope(""); setPrice(""); setNote(""); setFormError(""); },
    onError: (e: Error) => setFormError(e.message),
    onSettled: () => { void queryClient.invalidateQueries({ queryKey: key(taskId) }); void queryClient.invalidateQueries({ queryKey: ["task-reopen-offers"] }); void queryClient.invalidateQueries({ queryKey: ["notifications"] }); },
  });
  const busy = action.isPending;
  const turn = reopenTurn(current, userId);
  const offer = () => {
    const problem = reopenPriceError(price);
    if (problem) { setFormError(problem); return; }
    action.mutate(() => supabase.rpc("propose_reopen_price", { _request_id: current!.id, _amount: Number(price), _note: note.trim() || null }));
  };
  const pay = async () => {
    if (!current) return;
    if (!current.post_id && !deadline) { setFormError("Choose a deadline for the updates."); return; }
    try {
      const post = await action.mutateAsync(() => supabase.rpc("start_reopen_post", { _request_id: current.id, _deadline: new Date(`${deadline || "2099-01-01"}T23:59:00`).toISOString() })) as { id: string };
      // The usual milestone review and payment step takes over from here.
      setParams(prev => { const next = new URLSearchParams(prev); next.delete("panel"); next.set("post", post.id); return next; }, { replace: true });
    } catch { /* shown by onError */ }
  };

  if (isLoading) return <p role="status" className="text-sm text-muted-foreground">Loading…</p>;
  if (error) return <p role="alert" className="text-sm text-destructive">This could not be loaded. Close and reopen this task.</p>;
  const today = new Date().toISOString().slice(0, 10);
  return <section className="space-y-4" aria-label="More updates">
    <div className="rounded-md border border-border bg-muted/40 p-3">
      <p className="text-xs uppercase text-muted-foreground">Current status</p>
      <p className="mt-1 text-sm font-semibold" aria-live="polite">{current ? reopenStatusLabel(current, userId) : "Need more work from the same worker? Describe it below."}</p>
    </div>

    {canRequestReopen(taskStatus, isClient, current) && <div className="space-y-2 rounded-md border border-border p-4">
      <Label htmlFor={`reopen-scope-${taskId}`}>What updates do you need?</Label>
      <Textarea id={`reopen-scope-${taskId}`} rows={6} maxLength={REOPEN_SCOPE_MAX} placeholder="Describe the extra work in detail: what should change, what you expect to receive, and anything the worker needs to know." value={scope} onChange={e => setScope(e.target.value)} />
      <p className="text-xs text-muted-foreground">{scope.trim().length < REOPEN_SCOPE_MIN ? `${REOPEN_SCOPE_MIN - scope.trim().length} more characters needed — a detailed description is required so the milestone plan can be prepared.` : "This is extra, paid work. Your worker is notified and replies with a price."}</p>
      <Button size="sm" disabled={busy || scope.trim().length < REOPEN_SCOPE_MIN} onClick={() => action.mutate(() => supabase.rpc("request_task_reopen", { _task_id: taskId, _scope: scope }))}>{busy ? "Sending…" : "Send to worker"}</Button>
    </div>}

    {current && <div className="space-y-2 rounded-md border border-border p-4 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-2"><p className="font-semibold">Requested updates</p><time className="text-xs text-muted-foreground" dateTime={current.created_at}>{timestamp(current.created_at)}</time></div>
      <p className="whitespace-pre-wrap break-words">{current.scope}</p>
      {current.amount !== null && <p className="border-t border-border pt-2">{current.status === "negotiating" ? "Latest offer" : "Agreed price"}: <span className="font-semibold tabular-nums">{money(Number(current.amount))}</span>{current.status === "negotiating" && <span className="text-muted-foreground"> · offered by {current.amount_by === userId ? "you" : current.amount_by === current.client_id ? "the client" : "the worker"}</span>}</p>}
    </div>}

    {(turn === "price" || turn === "answer") && current && <div className="space-y-3 rounded-md border border-primary/40 p-4">
      {turn === "answer" && <Button size="sm" disabled={busy} onClick={() => action.mutate(() => supabase.rpc("accept_reopen_price", { _request_id: current.id }))}>Accept {money(Number(current.amount))}</Button>}
      <div className="space-y-1"><Label htmlFor={`reopen-price-${taskId}`}>{turn === "price" ? "Your price for these updates" : "Or make a counter-offer"}</Label><CurrencyInput id={`reopen-price-${taskId}`} value={price} onChange={e => setPrice(e.target.value)} /></div>
      <div className="space-y-1"><Label htmlFor={`reopen-note-${taskId}`}>Note (optional)</Label><Textarea id={`reopen-note-${taskId}`} rows={2} maxLength={1000} value={note} onChange={e => setNote(e.target.value)} /></div>
      <Button size="sm" variant={turn === "answer" ? "outline" : "default"} disabled={busy || !price.trim()} onClick={offer}>{busy ? "Sending…" : turn === "price" ? "Send price" : "Send counter-offer"}</Button>
      <p className="text-xs text-muted-foreground">The price stays open to negotiation until one side accepts the other's offer.</p>
    </div>}

    {turn === "pay" && current && <div className="space-y-3 rounded-md border border-primary/40 p-4">
      {!current.post_id && <div className="space-y-1"><Label htmlFor={`reopen-deadline-${taskId}`}>Deadline for the updates</Label><Input id={`reopen-deadline-${taskId}`} type="date" min={today} value={deadline} onChange={e => setDeadline(e.target.value)} /></div>}
      <Button size="sm" disabled={busy} onClick={() => void pay()}>{busy ? "Preparing…" : "Review milestones & pay"}</Button>
      <p className="text-xs text-muted-foreground">After payment the task is locked to the same worker and follows the usual milestone steps.</p>
    </div>}

    {reopenIsActive(current) && current && <Button size="sm" variant="ghost" disabled={busy} onClick={() => action.mutate(() => supabase.rpc("decline_task_reopen", { _request_id: current.id }))}>{isClient ? "Withdraw request" : "Decline request"}</Button>}
    {formError && <p role="alert" className="text-sm text-destructive">{formError}</p>}

    {Boolean(offers.data?.length) && <div><p className="text-xs uppercase text-muted-foreground">Offers</p><ol className="mt-2 space-y-2">
      {offers.data!.map(o => <li key={o.id} className="rounded-md border border-border p-3 text-sm">
        <div className="flex flex-wrap items-center justify-between gap-2"><p><span className="font-semibold tabular-nums">{money(Number(o.amount))}</span> <span className="text-muted-foreground">from {o.proposed_by === userId ? "you" : o.proposed_by === o.client_id ? "the client" : "the worker"}</span></p><time className="text-xs text-muted-foreground" dateTime={o.created_at}>{timestamp(o.created_at)}</time></div>
        {o.note && <p className="mt-1 whitespace-pre-wrap break-words text-muted-foreground">{o.note}</p>}
      </li>)}</ol></div>}

    {(data?.length ?? 0) > 1 && <div><p className="text-xs uppercase text-muted-foreground">Earlier requests</p><ul className="mt-2 space-y-2">
      {data!.slice(1).map(r => <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border p-3 text-sm"><span className="line-clamp-1 min-w-0 flex-1">{r.scope}</span><Badge variant="outline">{r.status === "funded" ? `Paid ${money(Number(r.amount))}` : "Closed"}</Badge></li>)}</ul></div>}
  </section>;
}
