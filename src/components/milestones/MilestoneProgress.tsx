import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { LoaderCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { blueprintKey, useBlueprint, useGenerateBlueprint } from "@/hooks/use-blueprint";
import { toast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";
import { LINK_SHARING_REMINDER, isSecureLink } from "@/lib/links";
import { MILESTONE_REVISION_LIMIT, canRequestMilestoneRevision, canReviewMilestone, canSubmitMilestone, isFinalPhase, milestoneEligible, phaseProgress, phaseUploadReady, type Milestone } from "@/lib/milestones";
import { UPLOAD_LIMIT_LABEL, UPLOAD_TOO_BIG, uploadTooBig } from "@/lib/task-files";
import { Checkbox } from "@/components/ui/checkbox";
import { Progress } from "@/components/ui/progress";
import { MilestoneCard, PlanSummary } from "./MilestonePlan";

const stamp = (iso: string) => new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(new Date(iso));

function SubmitForm({ milestone, final, onDone }: { milestone: Milestone; final: boolean; onDone: () => void }) {
  const [note, setNote] = useState("");
  const [url, setUrl] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const send = useMutation({
    mutationFn: async () => {
      let path: string | null = null;
      if (file) {
        path = `${milestone.task_id}/${crypto.randomUUID()}-${file.name.replace(/[^a-zA-Z0-9._-]/g, "_")}`;
        const { error: uploadError } = await supabase.storage.from("submission-files").upload(path, file);
        if (uploadError) throw new Error("Your file could not be uploaded. Try again.");
      }
      const { error } = await supabase.rpc("submit_milestone", { _milestone_id: milestone.id, _note: note, _url: url.trim() || null, _file_path: path });
      if (error) throw error;
    },
    onSuccess: () => { setNote(""); setUrl(""); setFile(null); toast({ title: final ? "Project sent for review" : "Phase completed", description: final ? "The client has been asked to review and approve the whole project." : "The client has been notified. You can keep working on the next phase." }); onDone(); },
    onError: (e: Error) => toast({ variant: "destructive", title: "Could not upload", description: e.message }),
  });
  const linkBad = url.trim() !== "" && !isSecureLink(url);
  const tooBig = !!file && uploadTooBig(file.size);
  return <form className="mt-4 space-y-3 border-t border-border pt-3" onSubmit={e => { e.preventDefault(); send.mutate(); }}>
    <div><Label htmlFor={`url-${milestone.id}`}>Link to your work</Label><Input id={`url-${milestone.id}`} className="mt-1" type="url" placeholder="https://…" value={url} onChange={e => setUrl(e.target.value)} aria-invalid={linkBad} /><p className="mt-1 text-xs text-muted-foreground">{linkBad ? "The link must start with https://" : LINK_SHARING_REMINDER}</p></div>
    <div><Label htmlFor={`file-${milestone.id}`}>Or upload a file</Label><Input id={`file-${milestone.id}`} key={file ? "picked" : "empty"} className="mt-1" type="file" onChange={e => setFile(e.target.files?.[0] ?? null)} aria-invalid={tooBig} /><p className="mt-1 text-xs text-muted-foreground">{tooBig ? UPLOAD_TOO_BIG : final ? `One file, up to ${UPLOAD_LIMIT_LABEL}. Add a link or a file, or both.` : `Optional. One file, up to ${UPLOAD_LIMIT_LABEL}.`}</p></div>
    <div><Label htmlFor={`note-${milestone.id}`}>Note (optional)</Label><Textarea id={`note-${milestone.id}`} className="mt-1" rows={2} maxLength={4000} value={note} onChange={e => setNote(e.target.value)} placeholder="Anything the client should know about this phase" /></div>
    <Button type="submit" size="sm" disabled={send.isPending || !phaseUploadReady(url, !!file, final) || linkBad || tooBig}>{send.isPending ? "Saving…" : final && milestone.status === "pending" ? "Complete final phase and send for review" : milestone.status === "revision_requested" ? "Send revision" : "Mark phase complete"}</Button>
  </form>;
}

function ReviewForm({ milestone, taskStatus, onDone }: { milestone: Milestone; taskStatus: string; onDone: () => void }) {
  const [feedback, setFeedback] = useState("");
  const review = useMutation({
    mutationFn: async (verify: boolean) => { const { error } = await supabase.rpc("review_milestone", { _milestone_id: milestone.id, _verify: verify, _feedback: feedback.trim() || null }); if (error) throw error; return verify; },
    onSuccess: verify => { setFeedback(""); toast({ title: verify ? "Milestone verified" : "Revision requested", description: "The worker has been notified." }); onDone(); },
    onError: (e: Error) => toast({ variant: "destructive", title: "Could not save your review", description: e.message }),
  });
  const canRevise = canRequestMilestoneRevision(milestone, taskStatus);
  return <div className="mt-4 space-y-3 border-t border-border pt-3">
    <div><Label htmlFor={`fb-${milestone.id}`}>Feedback</Label><Textarea id={`fb-${milestone.id}`} className="mt-1" rows={3} maxLength={4000} value={feedback} onChange={e => setFeedback(e.target.value)} placeholder="Optional. Reviewing a phase is not required: the worker keeps working and you approve the whole project at the end." /></div>
    <div className="flex flex-wrap gap-2">
      <Button size="sm" disabled={review.isPending} onClick={() => review.mutate(true)}>Mark phase as checked</Button>
      <Button size="sm" variant="outline" disabled={review.isPending || !canRevise || feedback.trim().length < 10} onClick={() => review.mutate(false)}>Request revision</Button>
    </div>
    <p className="text-xs text-muted-foreground">{canRevise ? `${MILESTONE_REVISION_LIMIT - milestone.revision_rounds_used} of ${MILESTONE_REVISION_LIMIT} revision rounds left. A revision needs at least 10 characters of feedback.` : "Both included revision rounds are used. You can mark the phase as checked, or raise a dispute."}</p>
  </div>;
}

/** Progress tab of a task: a progress bar and the phase checklist. The worker ticks a phase complete (the client is notified); only the final phase needs the delivered work. Nothing here moves money. */
export function MilestoneProgress({ taskId, taskStatus, userId, clientId }: { taskId: string; taskStatus: string; userId: string; clientId: string }) {
  const queryClient = useQueryClient();
  const generate = useGenerateBlueprint(taskId);
  const query = useBlueprint(taskId, generate.data?.status === "in_progress");
  const refresh = () => queryClient.invalidateQueries({ queryKey: blueprintKey(taskId) });
  const openFile = async (path: string) => {
    const { data, error } = await supabase.storage.from("submission-files").createSignedUrl(path, 300);
    if (error || !data) { toast({ variant: "destructive", title: "File could not be opened" }); return; }
    window.open(data.signedUrl, "_blank", "noopener,noreferrer");
  };
  const confirm = useMutation({
    mutationFn: async (id: string) => { const { error } = await supabase.rpc("confirm_blueprint", { _blueprint_id: id }); if (error) throw error; },
    onSuccess: () => { toast({ title: "Plan confirmed" }); void refresh(); },
    onError: (e: Error) => toast({ variant: "destructive", title: "Could not confirm the plan", description: e.message }),
  });
  // Ticking a phase completes it at once; a link, file or note is optional except on the final phase.
  const tick = useMutation({
    mutationFn: async (id: string) => { const { error } = await supabase.rpc("submit_milestone", { _milestone_id: id, _note: "", _url: null, _file_path: null }); if (error) throw error; },
    onSuccess: () => { toast({ title: "Phase completed", description: "The client has been notified." }); void refresh(); },
    onError: (e: Error) => { toast({ variant: "destructive", title: "Could not complete this phase", description: e.message }); void refresh(); },
  });
  if (query.isLoading) return <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground"><LoaderCircle className="h-4 w-4 animate-spin" />Loading milestones…</p>;
  if (query.isError || !query.data) return <div role="alert" className="text-sm"><p className="text-destructive">Milestones could not be loaded.</p><Button className="mt-2" size="sm" variant="outline" onClick={() => void query.refetch()}>Retry</Button></div>;
  const { blueprint, milestones, submissions, reviews, price } = query.data;
  const isClient = userId === clientId;
  if (!blueprint) {
    const result = generate.data;
    const working = generate.isPending || result?.status === "in_progress";
    if (price === null || !milestoneEligible(price) || taskStatus !== "locked") return <p className="text-sm text-muted-foreground">This task has no milestone plan.</p>;
    return <div className="space-y-3 text-sm">
      <p className="text-muted-foreground">This task has no milestone plan yet. A plan splits the work into a few phases; both of you confirm it before it is used.</p>
      {result && !working && result.status !== "generated" && <ul className="list-disc space-y-1 rounded-md border border-border bg-muted/40 p-3 pl-8">{(result.reasons ?? ["The plan is not available right now."]).map(r => <li key={r}>{r}</li>)}</ul>}
      <Button size="sm" disabled={working} onClick={() => generate.mutate()}>{working ? "Preparing the plan…" : "Prepare milestone plan"}</Button>
    </div>;
  }
  const mine = isClient ? blueprint.client_confirmed_at : blueprint.worker_accepted_at;
  const progress = phaseProgress(milestones);
  return <div className="space-y-4">
    <PlanSummary blueprint={blueprint} count={milestones.length} />
    {blueprint.status === "proposed" ? <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-primary/40 bg-primary/10 p-3 text-sm">
      <p>{!blueprint.worker_id ? "Workers can read this plan on your task. Milestones become active once you accept a worker and they agree." : mine ? "You confirmed this plan. Waiting for the other party." : "Both of you must confirm this plan before phases can be completed."}</p>
      {!mine && <Button size="sm" disabled={confirm.isPending} onClick={() => confirm.mutate(blueprint.id)}>Confirm plan</Button>}
    </div> : <p className="text-xs text-muted-foreground">Plan agreed by both parties{blueprint.agreed_at ? ` on ${stamp(blueprint.agreed_at)}` : ""}</p>}
    <div className="space-y-2 rounded-md border border-border p-4" aria-label="Task progress">
      <div className="flex items-center justify-between gap-3 text-sm"><p className="font-semibold">Progress</p><p className="tabular-nums text-muted-foreground" aria-live="polite">{progress.done} of {progress.total} phases complete · {progress.percent}%</p></div>
      <Progress value={progress.percent} aria-label={`${progress.percent}% complete`} />
      {taskStatus === "submitted" && <p className="text-xs text-muted-foreground">All phases are done and the project is with the client for review.</p>}
    </div>
    <div className="grid gap-3">{milestones.map(m => {
      const history = submissions.filter(s => s.milestone_id === m.id);
      return <MilestoneCard key={m.id} milestone={m} showStatus>
        {history.length > 0 && <ol className="mt-4 space-y-3 border-t border-border pt-3">{history.map(s => {
          const review = reviews.find(r => r.submission_id === s.id);
          return <li key={s.id} className="border-l-2 border-border pl-3">
            <p className="text-xs text-muted-foreground">{s.evidence_url || s.evidence_file_path ? `Upload ${s.version}` : "Marked complete"} · {stamp(s.submitted_at)}</p>
            {s.note && <p className="mt-1 whitespace-pre-wrap break-words">{s.note}</p>}
            {s.evidence_url && <a className="mt-1 block break-all text-primary underline" href={s.evidence_url} target="_blank" rel="noopener noreferrer">{s.evidence_url}</a>}
            {s.evidence_file_path && <Button className="mt-1 h-auto p-0" variant="link" size="sm" onClick={() => void openFile(s.evidence_file_path!)}>Open uploaded file</Button>}
            {review && <p className="mt-2 whitespace-pre-wrap break-words text-muted-foreground">{review.decision === "verified" ? "Verified" : `Revision ${review.revision_round} requested`} · {stamp(review.created_at)}{review.feedback ? ` — ${review.feedback}` : ""}</p>}
          </li>;
        })}</ol>}
        {!isClient && canSubmitMilestone(m, blueprint.status, taskStatus, milestones) && (isFinalPhase(m, milestones) || m.status === "revision_requested"
          ? <><p className="mt-4 border-t border-border pt-3 text-sm font-medium">{m.status === "revision_requested" ? "The client asked for changes on this phase." : "Final phase: add the delivered work to complete it and send the whole project for review."}</p><SubmitForm milestone={m} final={isFinalPhase(m, milestones)} onDone={() => void refresh()} /></>
          : <div className="mt-4 border-t border-border pt-3">
              <div className="flex items-center gap-3"><Checkbox id={`tick-${m.id}`} checked={false} disabled={tick.isPending} onCheckedChange={v => { if (v === true) tick.mutate(m.id); }} /><Label htmlFor={`tick-${m.id}`} className="cursor-pointer">{tick.isPending ? "Saving…" : "Mark this phase as complete"}</Label></div>
              <details className="mt-2 text-sm"><summary className="cursor-pointer text-primary">Add a link, file or note with it (optional)</summary><SubmitForm milestone={m} final={false} onDone={() => void refresh()} /></details>
            </div>)}
        {m.status !== "pending" && m.status !== "revision_requested" && <p className="mt-3 flex items-center gap-3 text-sm"><Checkbox checked disabled aria-label="Phase complete" />Completed</p>}
        {!isClient && blueprint.status === "agreed" && m.status === "pending" && !canSubmitMilestone(m, blueprint.status, taskStatus, milestones) && taskStatus === "locked" && <p className="mt-3 text-xs text-muted-foreground">Opens once the earlier phase is complete.</p>}
        {isClient && canReviewMilestone(m, taskStatus) && <ReviewForm milestone={m} taskStatus={taskStatus} onDone={() => void refresh()} />}
      </MilestoneCard>;
    })}</div>
  </div>;
}
