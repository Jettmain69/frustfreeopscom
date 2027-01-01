import { professionalWording } from "@/lib/member-wording";
import { useState } from "react";
import type { FormEvent } from "react";
import { useQuery } from "@tanstack/react-query";
import { Ban, Pencil } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";
import { toast } from "@/hooks/use-toast";
import { money } from "@/lib/currency";
import { requestWhopRefund } from "@/lib/refunds";
import { LIVE_EDIT_MESSAGE, canClientCancel, canClientEdit, isLive, type CancellationQuote } from "@/lib/task-lifecycle";

type Task = Tables<"tasks">;

/** Client edit (before live) and cancel (funded, unassigned) controls for one task. */
export function TaskClientActions({ task, onChanged, hiring }: { task: Task; hiring?: boolean; onChanged: () => void }) {
  const [editOpen, setEditOpen] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [title, setTitle] = useState(task.title);
  const [description, setDescription] = useState(task.description);
  const [deadline, setDeadline] = useState(task.deadline?.slice(0, 10) ?? "");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  // The server works out the worker's pay and the refund; this only shows them.
  const quote = useQuery({
    queryKey: ["cancellation-quote", task.id, task.status],
    enabled: cancelOpen,
    staleTime: 0,
    queryFn: async () => { const { data, error: err } = await supabase.rpc("task_cancellation_quote", { _task_id: task.id }); if (err) throw err; return data as unknown as CancellationQuote; },
  });
  const q = quote.data;

  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (!deadline) { setError("Choose a deadline."); return; }
    setBusy(true); setError("");
    const { error: err } = await supabase.rpc("client_edit_task", { _task_id: task.id, _title: title, _description: description, _deadline: new Date(`${deadline}T12:00:00`).toISOString() });
    setBusy(false);
    if (err) { setError(err.message); return; }
    toast({ title: "Task updated" }); setEditOpen(false); onChanged();
  };
  const cancel = async () => {
    setBusy(true);
    try {
      if (!task.paid_at) {
        // Nothing was paid, so there is nothing to refund.
        const { error: err } = await supabase.rpc("client_cancel_task", { _task_id: task.id });
        if (err) throw err;
        toast({ title: "Task cancelled", description: "Nothing was charged." });
        setCancelOpen(false);
        return;
      }
      const result = await requestWhopRefund(task.id);
      toast({ title: "Task cancelled", description: result.status === "completed" ? `Whop confirmed a refund of ${money(result.amount)}. Your bank may take time to credit it.` : "Your refund is processing through Whop." });
      setCancelOpen(false);
    } catch (err) {
      toast({ variant: "destructive", title: task.paid_at ? "Refund needs attention" : "Task could not be cancelled", description: err instanceof Error ? err.message : "Please retry." });
    } finally { setBusy(false); onChanged(); }
  };

  return <>
    {canClientEdit(task.status) && task.status !== "needs_client_revision" && <Button className="mt-4" size="sm" variant="outline" onClick={() => { setTitle(task.title); setDescription(task.description); setDeadline(task.deadline?.slice(0, 10) ?? ""); setError(""); setEditOpen(true); }}><Pencil />Edit details</Button>}
    {!hiring && isLive(task.status) && <p className="mt-4 text-xs text-muted-foreground sm:max-w-48 sm:ml-auto">{LIVE_EDIT_MESSAGE}</p>}
    {canClientCancel(task) && <Button className="mt-3" size="sm" variant="ghost" onClick={() => setCancelOpen(true)}><Ban />Cancel Task</Button>}
    {task.status === "cancelled" && task.refund_amount !== null && <div className="mt-3 space-y-2"><p className="text-xs text-muted-foreground">Refund {money(task.refund_amount)} · {task.refund_status === "completed" ? "Confirmed by Whop" : task.refund_status === "failed" ? "Failed — retry required" : task.refund_status === "processing" ? "Processing through Whop" : "Awaiting processing"}{Number(task.cancellation_fee) > 0 ? ` (after ${money(task.cancellation_fee ?? 0)} cancellation fee)` : ""}{Number(task.cancellation_worker_amount) > 0 ? ` · ${money(task.cancellation_worker_amount ?? 0)} paid to the professional for completed milestones` : ""}</p>{task.refund_status !== "completed" && <Button size="sm" variant="outline" disabled={busy} onClick={() => void cancel()}>Retry refund</Button>}</div>}

    <Dialog open={editOpen} onOpenChange={setEditOpen}>
      <DialogContent className="workspace-theme border-border bg-card text-card-foreground sm:max-w-xl">
        <DialogHeader><DialogTitle>Edit task details</DialogTitle><DialogDescription>You can change these until the task goes live.</DialogDescription></DialogHeader>
        <form onSubmit={save} className="space-y-4">
          {error && <p role="alert" className="text-sm text-destructive">{professionalWording(error)}</p>}
          <div className="space-y-2"><Label htmlFor={`edit-title-${task.id}`}>Task title</Label><Input id={`edit-title-${task.id}`} value={title} maxLength={140} required onChange={e => setTitle(e.target.value)} /></div>
          <div className="space-y-2"><Label htmlFor={`edit-desc-${task.id}`}>Description</Label><Textarea id={`edit-desc-${task.id}`} rows={5} value={description} maxLength={5000} required onChange={e => setDescription(e.target.value)} /></div>
          <div className="space-y-2"><Label htmlFor={`edit-deadline-${task.id}`}>Deadline</Label><Input id={`edit-deadline-${task.id}`} type="date" value={deadline} required onChange={e => setDeadline(e.target.value)} /></div>
          <DialogFooter><Button type="button" variant="outline" onClick={() => setEditOpen(false)}>Close</Button><Button type="submit" disabled={busy}>{busy ? "Saving…" : "Save changes"}</Button></DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
    <Dialog open={cancelOpen} onOpenChange={o => { if (!busy) setCancelOpen(o); }}>
      <DialogContent className="workspace-theme border-border bg-card text-card-foreground sm:max-w-lg">
        <DialogHeader><DialogTitle>Cancel this task?</DialogTitle><DialogDescription>There is no cancellation fee. Before a professional is assigned you get the task price and platform fee back; after that you pay only for the milestones your professional has completed.</DialogDescription></DialogHeader>
        {quote.isLoading ? <p role="status" className="text-sm text-muted-foreground">Working out your refund…</p>
          : quote.error || !q ? <p role="alert" className="text-sm text-destructive">The refund could not be worked out. Close this and try again.</p>
          : !q.allowed ? <p role="alert" className="text-sm text-destructive">{q.reason}</p>
          : q.stage === "unpaid" ? <p className="text-sm">You have not paid for this task, so nothing is charged and it will not be shown to professionals.</p>
          : <dl className="space-y-2 rounded-md border border-border p-4 text-sm">
            <div className="flex justify-between gap-4"><dt className="text-muted-foreground">Task price</dt><dd className="tabular-nums">{money(q.base ?? 0)}</dd></div>
            {Number(q.platform_fee_refund) > 0 && <div className="flex justify-between gap-4"><dt className="text-muted-foreground">Platform fee returned</dt><dd className="tabular-nums">{money(q.platform_fee_refund ?? 0)}</dd></div>}
            {Number(q.worker_pay) > 0 && <div className="flex justify-between gap-4"><dt className="text-muted-foreground">Paid to the professional for completed milestones</dt><dd className="tabular-nums">−{money(q.worker_pay ?? 0)}</dd></div>}
            <div className="flex justify-between gap-4"><dt className="text-muted-foreground">Cancellation fee</dt><dd className="tabular-nums">{Number(q.fee) > 0 ? `−${money(q.fee ?? 0)}` : "None"}</dd></div>
            <div className="flex justify-between gap-4 border-t border-border pt-2 font-semibold"><dt>Refund to you</dt><dd className="tabular-nums">{money(q.refund ?? 0)}</dd></div>
          </dl>}
        <DialogFooter><Button variant="outline" disabled={busy} onClick={() => setCancelOpen(false)}>Keep task</Button><Button variant="destructive" disabled={busy || !q?.allowed} onClick={() => void cancel()}>{busy ? "Cancelling…" : "Cancel Task"}</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  </>;
}
