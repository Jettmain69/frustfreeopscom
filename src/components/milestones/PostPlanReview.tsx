import { professionalWording } from "@/lib/member-wording";
import { useEffect, useRef, useState } from "react";
import { CreditCard, LoaderCircle, Pencil } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useGeneratePostPlan, usePostPlan } from "@/hooks/use-blueprint";
import { startWhopCheckout } from "@/lib/checkout";
import { money } from "@/lib/currency";
import { POST_PLAN_PROBLEM, asList, canPayForPost, milestoneEligible, type PlanMilestone } from "@/lib/milestones";
import { MilestoneCard, PlanSummary } from "./MilestonePlan";

type SavedPlan = { total_hours: number; budget_cents: number; analysis?: unknown; milestones: PlanMilestone[] };

function Review({ postId, onClose, onEdit }: { postId: string; onClose: () => void; onEdit: () => void }) {
  const generate = useGeneratePostPlan(postId);
  const waiting = generate.data?.status === "in_progress";
  const query = usePostPlan(postId, waiting);
  const post = query.data;
  const asked = useRef(false);
  const [paying, setPaying] = useState(false);
  const [payError, setPayError] = useState("");
  const price = post ? Number(post.price) : 0;
  const plan = (post?.blueprint ?? null) as unknown as SavedPlan | null;
  const eligible = !!post && milestoneEligible(price);
  // The plan is prepared as soon as the details are saved; a recorded answer for this post is not asked for again.
  useEffect(() => {
    if (!post || post.status !== "awaiting_payment" || !eligible || plan || post.blueprint_status !== "none" || asked.current) return;
    asked.current = true;
    generate.mutate();
  }, [post, eligible, plan, generate]);

  if (query.isLoading) return <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground"><LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />Loading your task…</p>;
  if (query.isError || !post) return <><p role="alert" className="text-sm text-destructive">This task could not be found. Please enter the details again.</p><DialogFooter><Button onClick={onEdit}>Enter task details</Button></DialogFooter></>;
  if (post.status !== "awaiting_payment") return <><p className="text-sm">This task is already paid for. It appears in your task list as soon as the payment is confirmed.</p><DialogFooter><Button onClick={onClose}>Close</Button></DialogFooter></>;

  const busy = eligible && !plan && (generate.isPending || waiting);
  const problem = plan || busy || !eligible ? null : post.blueprint_status !== "none" ? post.blueprint_status : generate.data && generate.data.status !== "generated" ? generate.data.status : null;
  const reasons = problem ? (asList<string>(post.blueprint_reasons).length ? asList<string>(post.blueprint_reasons) : generate.data?.reasons ?? []) : [];
  const milestones = plan?.milestones ?? [];
  const total = price + Number(post.platform_fee);
  const canPay = canPayForPost({ price, hasPlan: !!plan }) && !busy;

  const pay = async () => {
    setPaying(true); setPayError("");
    try {
      if (plan) { const { error } = await supabase.rpc("review_post_blueprint", { _post_id: postId }); if (error) throw error; }
      window.location.assign(await startWhopCheckout({ kind: "task_post", postId }));
    } catch (e) { setPaying(false); setPayError(e instanceof Error ? e.message : "Payment is not available right now. Try again."); }
  };

  return <>
    <p className="break-words text-sm"><span className="font-semibold">{post.title}</span> · <span className="tabular-nums">{money(price)}</span></p>
    {busy && <p role="status" className="flex items-center gap-2 rounded-md border border-border bg-muted/40 p-3 text-sm"><LoaderCircle className="h-4 w-4 shrink-0 animate-spin" aria-hidden="true" />Preparing the milestone plan from your task details. This can take up to a minute…</p>}
    {plan && <>
      <PlanSummary blueprint={{ version: 1, total_hours: plan.total_hours, budget_cents: plan.budget_cents, analysis: plan.analysis ?? null }} count={milestones.length} />
      <div className="grid gap-3">{milestones.map(m => <MilestoneCard key={m.sequence} milestone={m} />)}</div>
      <p className="text-sm text-muted-foreground">After payment your task goes live on Home and every professional can read these milestones. They become active once you accept a professional.</p>
    </>}
    {!eligible && <p className="rounded-md border border-border bg-muted/40 p-3 text-sm">This task will be posted without a milestone plan.</p>}
    {problem && <div role="alert" className="space-y-2 rounded-md border border-amber-500/40 bg-amber-500/10 p-3 text-sm">
      <p className="font-medium">{POST_PLAN_PROBLEM[problem] ?? POST_PLAN_PROBLEM.failed}</p>
      {reasons.length > 0 && <ul className="list-disc space-y-1 pl-5">{reasons.map(r => <li key={r} className="break-words">{r}</li>)}</ul>}
      <p>{problem === "failed" ? "Try again in a moment. Payment opens once the plan is ready." : "Edit the task details to fix this. Payment opens once a milestone plan can be prepared."}</p>
    </div>}
    {payError && <p role="alert" className="text-sm text-destructive">{professionalWording(payError)}</p>}
    <DialogFooter className="gap-2">
      <Button variant="outline" disabled={paying} onClick={onEdit}><Pencil aria-hidden="true" />Edit task details</Button>
      {problem === "failed" && <Button variant="outline" disabled={generate.isPending} onClick={() => generate.mutate()}>Try again</Button>}
      <Button disabled={!canPay || paying} onClick={() => void pay()}>{paying ? <LoaderCircle className="animate-spin" aria-hidden="true" /> : <CreditCard aria-hidden="true" />}{paying ? "Opening payment…" : `Make Payment · ${money(total)}`}</Button>
    </DialogFooter>
  </>;
}

/** Step two of posting: the client reads the milestone plan prepared from the task details, then pays. Nothing is live before payment. */
export function PostPlanReview({ postId, onClose, onEdit }: { postId: string | null; onClose: () => void; onEdit: () => void }) {
  // The post is only live once payment is confirmed, so clicking past this step must not discard it:
  // the review closes only through its own buttons.
  const keepOpen = (event: Event) => event.preventDefault();
  return <Dialog open={postId !== null} onOpenChange={open => { if (!open) onClose(); }}>
    <DialogContent onInteractOutside={keepOpen} onEscapeKeyDown={keepOpen} className="workspace-theme max-h-[90vh] overflow-y-auto border-border bg-card text-card-foreground sm:max-w-2xl">
      <DialogHeader><DialogTitle>Review your milestones</DialogTitle><DialogDescription>Check the plan for your task, then make the payment to put it live.</DialogDescription></DialogHeader>
      {postId && <Review key={postId} postId={postId} onClose={onClose} onEdit={onEdit} />}
    </DialogContent>
  </Dialog>;
}
