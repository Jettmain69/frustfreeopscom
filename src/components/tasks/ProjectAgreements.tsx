import { FALLBACK_REFRESH_MS } from "@/lib/refresh";
import { useCallback, useEffect, useState } from "react";
import { useLiveReload } from "@/hooks/use-live-updates";
import { FileSignature } from "lucide-react";
import { Button } from "@/components/ui/button";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";
import { toast } from "@/hooks/use-toast";
import { money } from "@/lib/currency";
import { MilestonePlan } from "@/components/milestones/MilestonePlan";
import { activityForRole, type DashboardRole } from "@/lib/dashboard-activity";

type Agreement = Tables<"task_agreements">;

/** Both parties must agree to the Project Agreement before a task locks to the worker. */
export function ProjectAgreements({ userId, role, refreshKey, onChanged }: { userId: string; role: DashboardRole; refreshKey?: number; onChanged: () => void }) {
  const [items, setItems] = useState<Agreement[]>([]);
  const [open, setOpen] = useState<Agreement | null>(null);
  const [busy, setBusy] = useState(false);
  const [planBusy, setPlanBusy] = useState(false);
  const [declining, setDeclining] = useState<Agreement | null>(null);
  const load = useCallback(async () => {
    const { data } = await supabase.from("task_agreements").select("*").eq("status", "pending").eq(role === "client" ? "client_id" : "worker_id", userId).order("created_at", { ascending: false });
    setItems(activityForRole(data ?? [], userId, role));
  }, [userId, role]);
  useEffect(() => { void load(); }, [load, refreshKey]);
  useEffect(() => { const id = window.setInterval(() => { if (document.visibilityState === "visible") void load(); }, FALLBACK_REFRESH_MS); return () => window.clearInterval(id); }, [load]);
  useLiveReload(() => void load());
  const respond = async (agree: boolean, target: Agreement | null = open) => {
    if (!target) return;
    setBusy(true);
    const { data, error } = await supabase.rpc("respond_task_agreement", { _agreement_id: target.id, _agree: agree });
    setBusy(false);
    if (error) { toast({ variant: "destructive", title: "Could not save your response", description: error.message }); return; }
    toast({ title: !agree ? "Agreement declined" : data?.status === "accepted" ? "Agreement complete" : "You agreed", description: !agree ? "The task is available again." : data?.status === "accepted" ? "The task is locked and the work timer has started." : "Waiting for the other party." });
    setOpen(null); await load(); onChanged();
  };
  if (!items.length) return null;
  const mine = (a: Agreement) => (a.client_id === userId ? a.client_agreed_at : a.worker_agreed_at);
  return <section className="mt-8" aria-labelledby="agreements-heading">
    <h2 id="agreements-heading" className="text-xl font-semibold">Project agreements</h2>
    <p className="mt-1 text-sm text-muted-foreground">The task starts once both of you agree.</p>
    <div className="mt-4 grid gap-3">{items.map(a => <article key={a.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-card p-4">
      <div className="min-w-0"><p className="break-words font-medium">{a.title}</p><p className="mt-1 text-sm text-muted-foreground">{money(a.price)} · {mine(a) ? "You agreed — waiting for the other party" : "Your agreement is needed"}</p></div>
      <div className="flex flex-wrap gap-2">
        <Button size="sm" variant="ghost" disabled={busy} onClick={() => setDeclining(a)}>Decline</Button>
        <Button size="sm" variant={mine(a) ? "outline" : "default"} onClick={() => setOpen(a)}><FileSignature />Review agreement</Button>
      </div>
    </article>)}</div>
    <Dialog open={open !== null} onOpenChange={o => { if (!o && !busy) setOpen(null); }}>
      <DialogContent className="workspace-theme max-h-[90vh] overflow-y-auto border-border bg-card text-card-foreground sm:max-w-2xl">
        <DialogHeader><DialogTitle>Project Agreement</DialogTitle><DialogDescription>Please read this summary. The task locks to the worker only after both parties agree.</DialogDescription></DialogHeader>
        {open && <dl className="grid gap-4 text-sm">
          <div><dt className="text-xs uppercase text-muted-foreground">Task</dt><dd className="mt-1 break-words text-base font-semibold">{open.title}</dd></div>
          <div><dt className="text-xs uppercase text-muted-foreground">Full description</dt><dd className="mt-1 whitespace-pre-wrap break-words">{open.description}</dd></div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div><dt className="text-xs uppercase text-muted-foreground">Finalized price</dt><dd className="mt-1 font-semibold tabular-nums">{money(open.price)}</dd></div>
            <div><dt className="text-xs uppercase text-muted-foreground">Deadline</dt><dd className="mt-1">{open.deadline ? new Intl.DateTimeFormat(undefined, { dateStyle: "long" }).format(new Date(open.deadline)) : "No deadline"}</dd></div>
            <div><dt className="text-xs uppercase text-muted-foreground">Client</dt><dd className="mt-1">{open.client_name}{open.client_agreed_at && " · Agreed"}</dd></div>
            <div><dt className="text-xs uppercase text-muted-foreground">Worker</dt><dd className="mt-1">{open.worker_name}{open.worker_agreed_at && " · Agreed"}</dd></div>
          </div>
        </dl>}
        {open && <MilestonePlan key={open.id} taskId={open.task_id} price={Number(open.price)} onBusyChange={setPlanBusy} />}
        <DialogFooter><Button variant="outline" disabled={busy} onClick={() => setDeclining(open)}>Decline</Button>{open && !mine(open) && <Button disabled={busy || planBusy} onClick={() => void respond(true)}>{busy ? "Saving…" : planBusy ? "Preparing plan…" : "I Agree"}</Button>}</DialogFooter>
      </DialogContent>
    </Dialog>
    <AlertDialog open={declining !== null} onOpenChange={o => { if (!o) setDeclining(null); }}>
      <AlertDialogContent className="workspace-theme border-border bg-card text-card-foreground">
        <AlertDialogHeader><AlertDialogTitle>Decline this task?</AlertDialogTitle><AlertDialogDescription>{declining && `You are about to decline "${declining.title}" at ${money(declining.price)}. The agreement ends and the task goes back to open for other workers. This cannot be undone.`}</AlertDialogDescription></AlertDialogHeader>
        <AlertDialogFooter><AlertDialogCancel disabled={busy}>Keep task</AlertDialogCancel><AlertDialogAction disabled={busy} onClick={() => { const target = declining; setDeclining(null); void respond(false, target); }}>Yes, decline</AlertDialogAction></AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  </section>;
}
