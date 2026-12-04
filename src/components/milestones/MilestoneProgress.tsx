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
import { MILESTONE_REVISION_LIMIT, canRequestMilestoneRevision, canReviewMilestone, canSubmitMilestone, milestoneEligible, type Milestone } from "@/lib/milestones";
import { MilestoneCard, PlanSummary } from "./MilestonePlan";

const stamp = (iso: string) => new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(new Date(iso));

function SubmitForm({ milestone, onDone }: { milestone: Milestone; onDone: () => void }) {
  const [note, setNote] = useState("");
  const [url, setUrl] = useState("");
  const send = useMutation({
    mutationFn: async () => { const { error } = await supabase.rpc("submit_milestone", { _milestone_id: milestone.id, _note: note, _url: url.trim() || null }); if (error) throw error; },
    onSuccess: () => { setNote(""); setUrl(""); toast({ title: "Milestone submitted", description: "The client has been notified." }); onDone(); },
    onError: (e: Error) => toast({ variant: "destructive", title: "Could not submit", description: e.message }),
  });
  const linkBad = url.trim() !== "" && !isSecureLink(url);
  return <form className="mt-4 space-y-3 border-t border-border pt-3" onSubmit={e => { e.preventDefault(); send.mutate(); }}>
    <div><Label htmlFor={`note-${milestone.id}`}>What you completed</Label><Textarea id={`note-${milestone.id}`} className="mt-1" rows={3} maxLength={4000} value={note} onChange={e => setNote(e.target.value)} placeholder="Describe the work against the acceptance criteria" /></div>
    <div><Label htmlFor={`url-${milestone.id}`}>Evidence link (optional)</Label><Input id={`url-${milestone.id}`} className="mt-1" type="url" placeholder="https://…" value={url} onChange={e => setUrl(e.target.value)} aria-invalid={linkBad} /><p className="mt-1 text-xs text-muted-foreground">{linkBad ? "The link must start with https://" : LINK_SHARING_REMINDER}</p></div>
    <Button type="submit" size="sm" disabled={send.isPending || note.trim().length < 10 || linkBad}>{send.isPending ? "Submitting…" : milestone.status === "revision_requested" ? "Submit revision" : "Submit milestone"}</Button>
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
    <div><Label htmlFor={`fb-${milestone.id}`}>Feedback</Label><Textarea id={`fb-${milestone.id}`} className="mt-1" rows={3} maxLength={4000} value={feedback} onChange={e => setFeedback(e.target.value)} placeholder="Refer to the acceptance criteria. New requirements are not part of this plan." /></div>
    <div className="flex flex-wrap gap-2">
      <Button size="sm" disabled={review.isPending} onClick={() => review.mutate(true)}>Verify milestone</Button>
      <Button size="sm" variant="outline" disabled={review.isPending || !canRevise || feedback.trim().length < 10} onClick={() => review.mutate(false)}>Request revision</Button>
    </div>
    <p className="text-xs text-muted-foreground">{canRevise ? `${MILESTONE_REVISION_LIMIT - milestone.revision_rounds_used} of ${MILESTONE_REVISION_LIMIT} revision rounds left. A revision needs at least 10 characters of feedback.` : "Both included revision rounds are used. You can verify the milestone, or raise a dispute if the criteria are still not met."}</p>
  </div>;
}

/** Milestones tab of a task: plan confirmation, worker submissions and client reviews. Nothing here moves money or changes the task status. */
export function MilestoneProgress({ taskId, taskStatus, userId, clientId }: { taskId: string; taskStatus: string; userId: string; clientId: string }) {
  const queryClient = useQueryClient();
  const generate = useGenerateBlueprint(taskId);
  const query = useBlueprint(taskId, generate.data?.status === "in_progress");
  const refresh = () => queryClient.invalidateQueries({ queryKey: blueprintKey(taskId) });
  const confirm = useMutation({
    mutationFn: async (id: string) => { const { error } = await supabase.rpc("confirm_blueprint", { _blueprint_id: id }); if (error) throw error; },
    onSuccess: () => { toast({ title: "Plan confirmed" }); void refresh(); },
    onError: (e: Error) => toast({ variant: "destructive", title: "Could not confirm the plan", description: e.message }),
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
      <p className="text-muted-foreground">This task has no milestone plan yet. A plan splits the work into checkpoints with acceptance criteria; both of you confirm it before it is used.</p>
      {result && !working && result.status !== "generated" && <ul className="list-disc space-y-1 rounded-md border border-border bg-muted/40 p-3 pl-8">{(result.reasons ?? ["The plan is not available right now."]).map(r => <li key={r}>{r}</li>)}</ul>}
      <Button size="sm" disabled={working} onClick={() => generate.mutate()}>{working ? "Preparing the plan…" : "Prepare milestone plan"}</Button>
    </div>;
  }
  const mine = isClient ? blueprint.client_confirmed_at : blueprint.worker_accepted_at;
  const verified = milestones.filter(m => m.status === "verified").length;
  return <div className="space-y-4">
    <PlanSummary blueprint={blueprint} count={milestones.length} />
    {blueprint.status === "proposed" ? <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-primary/40 bg-primary/10 p-3 text-sm">
      <p>{!blueprint.worker_id ? "Workers can read this plan on your task. Milestones become active once you accept a worker and they agree." : mine ? "You confirmed this plan. Waiting for the other party." : "Both of you must confirm this plan before milestones can be submitted."}</p>
      {!mine && <Button size="sm" disabled={confirm.isPending} onClick={() => confirm.mutate(blueprint.id)}>Confirm plan</Button>}
    </div> : <p className="text-sm font-medium tabular-nums">{verified} of {milestones.length} milestones verified · agreed by both parties{blueprint.agreed_at ? ` on ${stamp(blueprint.agreed_at)}` : ""}</p>}
    <div className="grid gap-3">{milestones.map(m => {
      const history = submissions.filter(s => s.milestone_id === m.id);
      return <MilestoneCard key={m.id} milestone={m} showStatus>
        {history.length > 0 && <ol className="mt-4 space-y-3 border-t border-border pt-3">{history.map(s => {
          const review = reviews.find(r => r.submission_id === s.id);
          return <li key={s.id} className="border-l-2 border-border pl-3">
            <p className="text-xs text-muted-foreground">Submission {s.version} · {stamp(s.submitted_at)}</p>
            <p className="mt-1 whitespace-pre-wrap break-words">{s.note}</p>
            {s.evidence_url && <a className="mt-1 block break-all text-primary underline" href={s.evidence_url} target="_blank" rel="noopener noreferrer">{s.evidence_url}</a>}
            {review && <p className="mt-2 whitespace-pre-wrap break-words text-muted-foreground">{review.decision === "verified" ? "Verified" : `Revision ${review.revision_round} requested`} · {stamp(review.created_at)}{review.feedback ? ` — ${review.feedback}` : ""}</p>}
          </li>;
        })}</ol>}
        {!isClient && canSubmitMilestone(m, blueprint.status, taskStatus) && <SubmitForm milestone={m} onDone={() => void refresh()} />}
        {isClient && canReviewMilestone(m, taskStatus) && <ReviewForm milestone={m} taskStatus={taskStatus} onDone={() => void refresh()} />}
      </MilestoneCard>;
    })}</div>
  </div>;
}
