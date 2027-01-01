import { agreementHref, applicationHref, fromExplore } from "@/lib/connecting/navigation";
import { useMyProjects } from "@/hooks/use-fixed-hiring";
import { useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/contexts/auth-context";
import { usePayoutGate } from "@/hooks/use-payout-gate";
import { supabase } from "@/integrations/supabase/client";
import { fixedHiringRpc } from "@/lib/fixed-hiring-rpc";
import { money } from "@/lib/currency";
import type { Applicant, BoardHiring, Project } from "@/lib/fixed-hiring";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { TaskPublicPlan } from "@/components/milestones/TaskPublicPlan";
import { toast } from "@/hooks/use-toast";

const statusText = {
  applied: "Applied · Awaiting client review.",
  shortlisted: "Shortlisted",
  declined: "Declined",
  selected: "Selected",
  "not selected": "Not selected",
};

export function HiringBadges({ call }: { call: boolean }) {
  return <div className="flex flex-wrap gap-2">
    <Badge>High-value project</Badge>
    {call && <Badge variant="outline">Call required</Badge>}
  </div>;
}

type Brief = { id: string; price: number; title: string; description: string; deadline: string | null; has_plan?: boolean };

function BookingLink({ url }: { url: string }) {
  return <Button asChild size="sm"><a href={url} target="_blank" rel="noreferrer">Book a call</a></Button>;
}

function ShortlistAction({ id, fallback }: { id: string; fallback: React.ReactNode }) {
  const projects = useMyProjects();
  const url = projects.data?.[id]?.url;
  return url ? <BookingLink url={url} /> : fallback;
}

export function ApplyAtPrice({ task, hiring }: { task: Brief; hiring: BoardHiring }) {
  const { user } = useAuth();
  const { requirePayout } = usePayoutGate();
  const cache = useQueryClient();
  const [review, setReview] = useState(false);
  const [note, setNote] = useState("");
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const price = money(task.price);
  const location = useLocation();
  const submit = async () => {
    if (!user || sending || !requirePayout()) return;
    setSending(true);
    const { error } = await fixedHiringRpc("fixed_decision", {
      _task: task.id, _worker: user.id, _price: task.price, _action: "apply", _note: note,
    });
    setSending(false);
    if (error) toast({ variant: "destructive", title: "Could not apply", description: error.message });
    else setSent(true);
    void cache.invalidateQueries({ queryKey: ["fixed-board"] });
    void cache.invalidateQueries({ queryKey: ["fixed-projects"] });
  };
  const status = hiring.status ?? (sent ? "applied" : null);
  if (status) {
    const href = applicationHref(task.id);
    const view = <Button asChild size="sm"><Link to={location.pathname === "/connecting" ? fromExplore(href, location.search) : href}>View application</Link></Button>;
    return <div className="space-y-2">
      <p role="status" className="text-sm font-medium">{statusText[status]}</p>
      {status === "shortlisted" && hiring.call ? <ShortlistAction id={task.id} fallback={view} /> : view}
    </div>;
  }
  if (!review) return <Button size="sm" onClick={() => { if (requirePayout()) setReview(true); }}>Apply for {price}</Button>;
  return <section className="min-w-0 space-y-3 text-sm">
    <h4 className="break-words font-semibold">{task.title} · {price}</h4>
    <p>{task.deadline && "Due " + new Date(task.deadline).toLocaleString()} · {hiring.call ? "Call required" : "No call required"}</p>
    <p className="whitespace-pre-wrap break-words">{task.description}</p>
    {task.has_plan && <TaskPublicPlan taskId={task.id} />}
    <p>By applying, you agree to do the posted work for {price}. The client chooses who to hire.</p>
    <label className="block">Application note (optional)
      <Textarea maxLength={500} value={note} onChange={e => setNote(e.target.value)} />
    </label>
    <div className="flex flex-wrap gap-2">
      <Button size="sm" disabled={sending} onClick={() => void submit()}>Submit application</Button>
      <Button size="sm" variant="outline" disabled={sending} onClick={() => setReview(false)}>Cancel</Button>
    </div>
  </section>;
}

export function Applicants({ id, project, refresh }: { id: string; project: Project; refresh: () => void }) {
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState<string>();
  const cache = useQueryClient();
  const { key: visit } = useLocation();
  const decide = async (a: Applicant, action: "hire" | "shortlist" | "decline") => {
    if (busy) return;
    setBusy(true);
    const { error } = await fixedHiringRpc("fixed_decision", {
      _task: id, _worker: a.worker, _price: project.price, _action: action,
      _call_completed: action === "hire" && project.call,
    });
    setConfirm(undefined);
    if (error) toast({ variant: "destructive", title: "Decision failed", description: error.message });
    else if (action === "hire") toast({ title: "Professional selected", description: "Both parties must now accept the project agreement in Activity." });
    if (!error && action === "hire") {
      void cache.invalidateQueries({ queryKey: ["pending-agreements"] });
      void cache.invalidateQueries({ queryKey: ["connecting-overview"] });
    }
    await cache.invalidateQueries({ queryKey: ["fixed-projects"] });
    setBusy(false);
    refresh();
  };
  return <section id={"applicants-" + id} tabIndex={-1} className="mt-4 scroll-mt-24 space-y-3 border-t pt-3">
    <h4 className="font-semibold">Applicants ({project.applicants.length})</h4>
    {project.url && <a className="text-sm underline" href={project.url} target="_blank" rel="noreferrer">Calendar booking link</a>}
    {!project.applicants.length && <p className="text-sm text-muted-foreground">Waiting for applications at {money(project.price)}.</p>}
    {project.applicants.map(a => {
      const target = id + "-" + a.worker;
      const active = project.open && (a.status === "applied" || a.status === "shortlisted");
      return <article key={target} id={target} tabIndex={-1} className="space-y-2 rounded-md border p-3 text-sm focus:ring-2 focus:ring-primary">
        <div className="flex flex-wrap items-center gap-2">
          <strong className="break-words">{a.name}</strong>
          <Link className="underline" to={"/workers/" + a.worker} onClick={() => sessionStorage.setItem("review-applicant:" + visit, target)}>View profile</Link>
        </div>
        <p>{a.status === "applied" ? "Applied" : statusText[a.status]}</p>
        {a.note && <p className="whitespace-pre-wrap break-words">{a.note}</p>}
        {active && (confirm === a.worker ? <div className="space-y-2">
          <p className="break-words">{project.call && "By confirming, you acknowledge the call took place. "}Hire {a.name} for {money(project.price)} and send the agreement?</p>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" disabled={busy} onClick={() => void decide(a, "hire")}>Confirm hire</Button>
            <Button size="sm" variant="outline" disabled={busy} onClick={() => setConfirm(undefined)}>Cancel</Button>
          </div>
        </div> : <div className="flex flex-wrap gap-2">
          {(!project.call || a.status === "shortlisted") && <Button size="sm" className="h-auto whitespace-normal py-2" disabled={busy} onClick={() => setConfirm(a.worker)}>
            {project.call ? "Confirm call completed & hire" : "Hire"}
          </Button>}
          {a.status === "applied" && <Button size="sm" variant="outline" disabled={busy} onClick={() => void decide(a, "shortlist")}>Shortlist</Button>}
          <Button size="sm" variant="outline" disabled={busy} onClick={() => void decide(a, "decline")}>Decline</Button>
        </div>)}
      </article>;
    })}
    {!project.open && project.applicants.some(a => a.status === "selected") && <Link className="underline" to={agreementHref(id)}>Review project agreement</Link>}
  </section>;
}

export function MyApplications({ projects }: { projects: Record<string, Project> }) {
  const mine = Object.entries(projects).filter(([, p]) => !p.owner);
  if (!mine.length) return null;
  return <section className="mt-6 space-y-3">
    <h2 className="text-xl font-semibold">My applications</h2>
    {mine.map(([id, p]) => <article key={id} id={"application-" + id} tabIndex={-1} className="scroll-mt-24 space-y-2 rounded-lg border bg-card p-4 focus:ring-2 focus:ring-primary">
      <h3 className="break-words font-semibold">{p.title} · {money(p.price)}</h3>
      <p>{statusText[p.applicants[0].status]}</p>
      {p.applicants[0].note && <p className="break-words text-sm">{p.applicants[0].note}</p>}
      {p.url && <><BookingLink url={p.url} />
        <p className="text-sm">Choose a time on the client’s booking page. Opening the page does not confirm a booking.</p></>}
      {p.applicants[0].status === "selected" && <Link className="underline" to={agreementHref(id)}>Review project agreement</Link>}
    </article>)}
  </section>;
}
