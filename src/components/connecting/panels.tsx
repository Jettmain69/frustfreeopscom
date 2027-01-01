import { useAuth } from "@/contexts/auth-context";
import { agreementHref, fromExplore, latestRelationships } from "@/lib/connecting/navigation";
import { requiresSelection } from "@/lib/fixed-hiring";
import { ApplyAtPrice, HiringBadges } from "@/components/tasks/FixedHiring";
import { useBoardHiring } from "@/hooks/use-fixed-hiring";
import { FoundingBadge } from "@/components/FoundingBadge";
import { useEffect, useState, type ReactNode } from "react";
import { Link, useLocation } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { AlertTriangle, ArrowRight, BadgeCheck, CalendarDays, CheckCircle2, ChevronDown, CircleDot, Clock, FileText, Hourglass, MapPin, Minus, RotateCcw, ShieldCheck, Sparkles, Undo2, Users, X } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { money } from "@/lib/currency";
import { hourlyLabel, isHourly } from "@/lib/hourly";
import { postedAgo } from "@/lib/explorer";
import { STATE_META, countryCode, countryName, connectionJourney, connectingProjectHref, locationName, historyStats, isOpenState, withdrawalView, type Connection, type ConnectionState, type CountryStat, type GlobeTask, type MyTask, type WithdrawalRow } from "@/lib/connecting/geo";
import { cn } from "@/lib/utils";
import { TaskPublicToggle } from "@/components/tasks/TaskPublicToggle";
import { ShareRow } from "./ShareRow";
import { journeyPath } from "@/lib/intent";
import { useQueryClient } from "@tanstack/react-query";

const fullDate = (v: string) => new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(new Date(v));
const STATE_ICON: Record<ConnectionState, typeof Clock> = { interest: CircleDot, agreement: Hourglass, active: Sparkles, review: Clock, revision: Undo2, dispute: AlertTriangle, completed: CheckCircle2, resolved: BadgeCheck };
export const priceText = (t: { price: number; pricing_type: string | null; hourly_rate: number | null; max_hours: number | null }) => isHourly(t) ? hourlyLabel(t) : money(t.price);

/** "2d 4h left", counted from the stored time so it survives a reload, another device or a timezone change. */
export function timeLeft(iso: string | null, now: number) {
  if (!iso) return null;
  const ms = new Date(iso).getTime() - now;
  if (ms <= 0) return "Time is up";
  const h = Math.floor(ms / 3600_000), m = Math.floor((ms % 3600_000) / 60_000);
  return h >= 48 ? `${Math.floor(h / 24)}d ${h % 24}h left` : h >= 1 ? `${h}h ${m}m left` : `${m}m left`;
}
export function useNow(step = 30_000) { const [now, setNow] = useState(Date.now()); useEffect(() => { const id = window.setInterval(() => setNow(Date.now()), step); return () => window.clearInterval(id); }, [step]); return now; }

export function Panel({ title, eyebrow, onClose, collapsible = false, children }: { title: string; eyebrow?: ReactNode; onClose?: () => void; collapsible?: boolean; children: ReactNode }) {
  const [expanded, setExpanded] = useState(true);
  const heading = <div className="min-w-0">{eyebrow && <div className="mb-1 text-xs font-medium text-primary">{eyebrow}</div>}<h2 className="break-words font-sans text-base font-semibold not-italic leading-snug">{title}</h2></div>;
  return (
    <Collapsible asChild open={!collapsible || expanded} onOpenChange={setExpanded}>
    <aside aria-label={title} className="connect-glass absolute inset-x-2 bottom-16 z-20 flex max-h-[min(58%,calc(100%-11rem))] flex-col overflow-hidden animate-in fade-in-0 slide-in-from-bottom-4 md:inset-x-auto md:bottom-auto md:right-[4.25rem] md:top-20 md:max-h-[calc(100%-6rem)] md:w-[22rem] md:slide-in-from-right-4">
      <header className={cn("flex items-start justify-between gap-3", (!collapsible || expanded) && "border-b border-white/10", !collapsible && "px-4 py-3")}>
        {collapsible ? <CollapsibleTrigger asChild><button type="button" aria-label={`${expanded ? "Minimise" : "Expand"} ${title}`} title={expanded ? "Minimise" : "Expand"} className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-white/5 focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary">{heading}{expanded ? <Minus className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" /> : <ChevronDown className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />}</button></CollapsibleTrigger> : heading}
        {onClose && <button type="button" onClick={onClose} aria-label="Close panel" className="rounded-md p-1 text-muted-foreground hover:text-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"><X className="h-4 w-4" /></button>}
      </header>
      <CollapsibleContent asChild>
      <div className="flex-1 space-y-4 overflow-y-auto px-4 py-4 text-sm">{children}</div>
      </CollapsibleContent>
    </aside>
    </Collapsible>
  );
}
const Fact = ({ icon: Icon, children }: { icon: typeof Clock; children: ReactNode }) => <p className="flex items-start gap-2 text-muted-foreground"><Icon className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" /><span className="min-w-0 break-words">{children}</span></p>;
const Row = ({ label, value }: { label: string; value: ReactNode }) => <div className="flex items-baseline justify-between gap-3"><dt className="text-muted-foreground">{label}</dt><dd className="text-right font-medium tabular-nums">{value}</dd></div>;
export const StateBadge = ({ state }: { state: ConnectionState }) => { const Icon = STATE_ICON[state], meta = STATE_META[state]; return <span className="inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-xs font-semibold" style={{ borderColor: `${meta.color}66`, color: meta.color }}><Icon className="h-3.5 w-3.5" aria-hidden="true" />{meta.label}</span>; };
const Empty = ({ children }: { children: ReactNode }) => <p className="rounded-lg border border-dashed border-white/15 p-5 text-center text-muted-foreground">{children}</p>;
const itemClass = "w-full rounded-lg border border-white/10 bg-white/[0.03] p-3 text-left transition-colors hover:border-primary/50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary";

/** A worker's view of one open task, with the same interest action as Home. */
export function TaskCard({ task, payoutReady, viewOnly, onInterest, onClose }: { task: GlobeTask; payoutReady: boolean; viewOnly?: boolean; onInterest: (task: GlobeTask) => Promise<string | null>; onClose: () => void }) {
  const [full, setFull] = useState(false), [confirming, setConfirming] = useState(false), [busy, setBusy] = useState(false), [problem, setProblem] = useState("");
  const check = !isHourly(task) && requiresSelection(task.price);
  const hiring = useBoardHiring(check && !viewOnly ? [task.id] : []);
  const send = async () => { setBusy(true); const failed = await onInterest(task); setBusy(false); setConfirming(false); setProblem(failed ?? ""); };
  return (
    <Panel title={task.title} eyebrow={task.category} onClose={onClose}>
      <p className="text-2xl font-semibold text-primary">{priceText(task)}</p>
      <div className="space-y-2">
        <Fact icon={MapPin}>{task.country ? `Client in ${locationName(task.country, task.state)}` : "Client location unavailable"} · {task.client_name}</Fact>
        <Fact icon={FileText}>{isHourly(task) ? "Hourly project · USD" : "Fixed-price project · USD"}</Fact>
        <Fact icon={CalendarDays}>{task.deadline ? `Due ${fullDate(task.deadline)}` : "No deadline"} · {postedAgo(task.created_at)}</Fact>
        {isHourly(task) ? <Fact icon={ShieldCheck}>Hourly · card authorised</Fact> : task.is_funded && <Fact icon={ShieldCheck}>Project funded</Fact>}
      </div>
      <p className={cn("whitespace-pre-wrap break-words leading-6 text-foreground/85", !full && "line-clamp-4")}>{task.description}</p>
      {full && !!task.tags?.length && <p className="flex flex-wrap gap-1.5">{task.tags.map(tag => <span key={tag} className="connect-chip">{tag}</span>)}</p>}
      <button type="button" onClick={() => setFull(f => !f)} className="text-sm font-medium text-primary underline-offset-4 hover:underline">{full ? "Show less" : "View full task"}</button>
      <div className="space-y-2 border-t border-white/10 pt-4" aria-live="polite">
        {viewOnly ? <p className="text-muted-foreground">View only. Team accounts cannot send interest.</p>
          : check && !hiring.data ? <p>{hiring.isError ? "Refresh to load application details." : "Loading…"}</p>
          : hiring.data?.[task.id] ? <><HiringBadges call={hiring.data[task.id].call} /><ApplyAtPrice task={task} hiring={hiring.data[task.id]} /></>
          : task.awaiting_decision ? <><p className="flex items-center gap-2 font-medium text-primary"><CheckCircle2 className="h-4 w-4" aria-hidden="true" />Connection requested successfully.</p><p className="text-muted-foreground">You can now see this task in My Tasks. The client will review your profile and accept or decline.</p></>
          : task.declined ? <p className="text-muted-foreground">The client declined your interest in this task.</p>
          : !payoutReady ? <><p className="text-muted-foreground">Complete your payout setup to connect with clients and receive your earnings.</p><Button asChild size="sm"><Link to="/payout-setup">Complete Payout Setup</Link></Button></>
          : confirming ? <><p>Are you 100% sure you can complete "{task.title}" as described and deliver it within the deadline?</p><div className="flex gap-2"><Button size="sm" disabled={busy} onClick={() => void send()}>{busy ? "Sending…" : "Yes, I'm interested"}</Button><Button size="sm" variant="outline" disabled={busy} onClick={() => setConfirming(false)}>No</Button></div></>
          : <Button size="sm" onClick={() => setConfirming(true)}><CheckCircle2 aria-hidden="true" />I'm Interested</Button>}
        {problem && <p role="alert" className="text-destructive">{problem}</p>}
      </div>
    </Panel>
  );
}

/** A client's own open post with the workers who asked to connect. Decisions stay in My Tasks. */
export function MyTaskCard({ task, interests, live, selectedConnection, onSelectConnection, onClose }: { task: MyTask; interests: Connection[]; live: boolean; selectedConnection: string | null; onSelectConnection: (id: string) => void; onClose: () => void }) {
  const { search } = useLocation();
  const fee = Number(task.platform_fee ?? 0);
  const hiring = useBoardHiring(!isHourly(task) && requiresSelection(task.price) ? [task.id] : []).data?.[task.id];
  return (
    <Panel title={task.title} eyebrow={live ? "Your task is live!" : task.category} onClose={onClose}>
      <p className="text-2xl font-semibold text-primary">{priceText(task)}</p>
      <div className="space-y-2">
        <Fact icon={MapPin}>{locationName(task.country, task.state)}</Fact>
        <Fact icon={CalendarDays}>{task.deadline ? `Due ${fullDate(task.deadline)}` : "No deadline"}</Fact>
        {hiring ? <HiringBadges call={hiring.call} /> : <Fact icon={Users}>{interests.length ? `${interests.length} interested ${interests.length === 1 ? "worker" : "workers"}` : "Looking for professionals · 0 interested professionals"}</Fact>}
      </div>
      {live && !isHourly(task) && task.is_funded && <dl className="space-y-1.5 rounded-lg border border-primary/30 bg-primary/5 p-3"><p className="mb-1 font-semibold">Project successfully funded</p><Row label="Project value" value={money(task.price)} /><Row label="Client platform fee" value={money(fee)} /><Row label="Total paid" value={money(Number(task.price) + fee)} /></dl>}
      {isHourly(task) && <Fact icon={ShieldCheck}>Hourly · card authorised. Nothing is charged until you approve the hours.</Fact>}
      {hiring ? <p>Professionals apply at your posted price. Review applicants in My Tasks.</p> : <div>
        <h3 className="mb-2 font-sans text-xs font-semibold uppercase not-italic tracking-wide text-muted-foreground">Interested professionals</h3>
        {!interests.length ? <Empty>Your task is live.<br />Waiting for interested professionals.</Empty> : <ul className="space-y-2">{interests.map(c => (
          <li key={c.id} className={cn(itemClass, selectedConnection === c.id && "border-primary")}>
            <button type="button" className="w-full text-left focus-visible:outline-none" onClick={() => onSelectConnection(c.id)}><p className="font-medium">{c.other_name}</p><p className="text-xs text-muted-foreground">{locationName(c.other_country, c.other_state)} · {postedAgo(c.at).replace("Posted", "Interested")}</p></button>
            <div className="mt-2 flex flex-wrap gap-2">{c.other_id && <Button asChild size="sm" variant="outline"><Link to={`/workers/${c.other_id}`}>View Profile</Link></Button>}<Button asChild size="sm"><Link to={fromExplore(`/dashboard?task=${c.task_id}&negotiation=${c.id}`, search)}>Review Interest</Link></Button></div>
          </li>))}</ul>}
      </div>}
      <TaskPublicToggle taskId={task.id} title={task.title} />
      <div className="flex flex-wrap gap-2 border-t border-white/10 pt-4">
        <Button asChild size="sm"><Link to={fromExplore(hiring ? `/dashboard?applicants=${task.id}` : connectingProjectHref(task.id), search)}>
          {hiring ? "Review applicants" : "Open workspace"}
        </Link></Button>
      </div>
    </Panel>
  );
}

export function CountryCard({ code, stat, tasks, connections, isWorker, onTask, onExplore, onConnections, onReset, onClose }: { code: string; stat?: CountryStat; tasks: GlobeTask[]; connections: number; isWorker: boolean; onTask: (id: string) => void; onExplore: () => void; onConnections: () => void; onReset: () => void; onClose: () => void }) {
  const categories = [...new Set(tasks.map(t => t.category))];
  return (
    <Panel title={countryName(code)} eyebrow="Country" onClose={onClose}>
      <dl className="space-y-1.5">
        <Row label="Open tasks" value={isWorker ? tasks.length : stat?.open_tasks ?? 0} />
        {/* Member totals are withheld by the server while a country has only a few, so nobody can be singled out. */}
        {stat?.workers != null && <Row label="Professionals" value={stat.workers} />}
        {stat?.clients != null && <Row label="Clients" value={stat.clients} />}
        <Row label="Your connections here" value={connections} />
      </dl>
      {categories.length > 0 && <p className="flex flex-wrap gap-1.5">{categories.map(c => <span key={c} className="connect-chip">{c}</span>)}</p>}
      {isWorker && (tasks.length ? <ul className="space-y-2">{tasks.slice(0, 30).map(t => <li key={t.id}><button type="button" className={itemClass} onClick={() => onTask(t.id)}><p className="font-medium">{t.title}</p><p className="mt-0.5 text-xs text-muted-foreground">{t.category} · {priceText(t)}</p></button></li>)}</ul> : <Empty>No open opportunities here right now.</Empty>)}
      <div className="flex flex-wrap gap-2 border-t border-white/10 pt-4">{isWorker && <Button size="sm" onClick={onExplore}>Explore Tasks</Button>}<Button size="sm" variant="outline" onClick={onConnections}>View My Connections</Button><Button size="sm" variant="outline" onClick={onReset}><RotateCcw aria-hidden="true" />Reset Globe</Button></div>
    </Panel>
  );
}

export function ConnectionCard({ c, historical, onReplay, canReplay = true, replaying, onClose }: { c: Connection; historical?: boolean; onReplay?: () => void; canReplay?: boolean; replaying?: boolean; onClose: () => void }) {
  const { search } = useLocation();
  const now = useNow(), meta = STATE_META[c.state], worker = c.side === "worker";
  const note = c.state === "completed" ? (worker ? "Congratulations! Your project is complete." : "Project completed successfully.") : meta.note;
  return (
    <Panel title={c.title} eyebrow={historical ? "Historical connection" : <StateBadge state={c.state} />} onClose={onClose}>
      {historical && <StateBadge state={c.state} />}
      <p className="text-foreground/85">{note}</p>
      <FoundingBadge userId={c.other_id} />
      <div className="space-y-2">
        <Fact icon={Users}>{worker ? "Client" : "Professional"}: {c.other_name}</Fact>
        <Fact icon={MapPin}><span className="inline-flex flex-wrap items-center gap-1">{locationName(c.worker_country, c.worker_state)}<ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />{locationName(c.client_country, c.client_state)}{connectionJourney(c).sameState ? " · same state" : c.worker_country && c.worker_country === c.client_country ? " · domestic" : ""}</span></Fact>
        <Fact icon={FileText}>{priceText(c)} · {isHourly(c) ? "hourly" : "fixed price"}</Fact>
        {c.deadline && <Fact icon={CalendarDays}>Due {fullDate(c.deadline)}{isOpenState(c.state) && c.state !== "review" ? ` · ${timeLeft(c.deadline, now)}` : ""}</Fact>}
        {c.state === "review" && (c.review_due
          ? <Fact icon={Clock}>Review by {fullDate(c.review_due)} · {timeLeft(c.review_due, now)}. After that the work is approved automatically.</Fact>
          : <Fact icon={Clock}>Hourly work is approved and charged by the client; there is no automatic approval.</Fact>)}
        {c.state === "completed" && worker && <Fact icon={BadgeCheck}>{c.credited ? "Credited to your FrustFreeOps Wallet." : "Your wallet credit is not recorded yet."}</Fact>}
      </div>
      <p className="text-xs text-muted-foreground">{connectionJourney(c).sameState ? "Both ends of this journey stay within the recorded state. Points are illustrative; cities remain private." : connectionJourney(c).statePrecise ? "Journey points are placed within the recorded states, not at city locations." : "State information is missing or unrecognised for one or both members; those points use a country-level illustration. Cities remain private."}</p>
      <div className="flex flex-wrap gap-2 border-t border-white/10 pt-4">
        {c.kind === "interest" ? (worker ? <Button asChild size="sm"><Link to={fromExplore(`/dashboard?task=${c.task_id}&negotiation=${c.id}`, search)}>Open in My Tasks</Link></Button> : <><Button asChild size="sm"><Link to={fromExplore(`/dashboard?task=${c.task_id}&negotiation=${c.id}`, search)}>Review Interest</Link></Button>{c.other_id && <Button asChild size="sm" variant="outline"><Link to={`/workers/${c.other_id}`}>View Profile</Link></Button>}</>)
          : <Button asChild size="sm"><Link to={fromExplore(c.state === "agreement" ? agreementHref(c.task_id) : c.state === "review" && !worker ? "/dashboard?submission=" + c.task_id : connectingProjectHref(c.task_id), search)}>
            {c.state === "agreement" ? "Open agreement" : c.state === "review" && !worker ? "Review submission" : c.state === "dispute" ? "Open Dispute" : "Open workspace"}
          </Link></Button>}
        {c.state === "completed" && worker && <Button asChild size="sm" variant="outline"><Link to="/wallet">View Wallet</Link></Button>}
        {onReplay && canReplay && <Button size="sm" variant="outline" onClick={onReplay} disabled={replaying}><RotateCcw className={replaying ? "animate-spin [animation-direction:reverse]" : undefined} aria-hidden="true" />{replaying ? "Replaying…" : "Replay journey"}</Button>}
      </div>
      {c.state === "completed" && c.kind === "task" && <JourneyShare c={c} />}
      {historical && <p className="text-xs text-muted-foreground" role="status">{!canReplay ? ((worker ? c.worker_country : c.client_country) ? `This journey cannot be drawn on the globe because the ${worker ? "client" : "worker"} has no country on record.` : "This journey cannot be drawn on the globe because your account has no country yet.")
        : replaying ? "Replaying the journey from the professional to the client…" : "Replaying is a visual only. It never sends interest, notifications or payments."}</p>}
    </Panel>
  );
}

/**
 * Optional public card for one completed project: category, "completed" and the two countries only.
 * Nothing is published until the member confirms the preview, and the link can be switched off again.
 */
function JourneyShare({ c }: { c: Connection }) {
  const queryClient = useQueryClient(), key = ["journey-share", c.task_id];
  const [preview, setPreview] = useState(false), [busy, setBusy] = useState(false), [problem, setProblem] = useState("");
  const { data: shareId } = useQuery({ queryKey: key, queryFn: async () => { const { data, error } = await supabase.rpc("my_journey_share", { _task_id: c.task_id }); if (error) throw error; return (data as string | null) ?? null; } });
  const run = async (action: "create" | "revoke") => {
    setBusy(true); setProblem("");
    const { error } = action === "create" ? await supabase.rpc("create_journey_share", { _task_id: c.task_id }) : await supabase.rpc("revoke_journey_share", { _id: shareId! });
    setBusy(false);
    if (error) { setProblem(error.message); return; }
    setPreview(false); await queryClient.invalidateQueries({ queryKey: key });
  };
  return (
    <div className="space-y-3 rounded-lg border border-white/10 p-3">
      {shareId ? <><p className="font-medium">This journey is shared publicly.</p><ShareRow path={journeyPath(shareId)} title="A completed project on FrustFreeOps" /><Button size="sm" variant="outline" disabled={busy} onClick={() => void run("revoke")}>Stop sharing</Button></>
        : preview ? <><p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Preview of the public card</p>
            <div className="rounded-lg border border-primary/30 bg-primary/5 p-3"><p className="font-semibold text-primary">Project completed</p><p className="mt-1">{c.category}</p><p className="mt-1 text-muted-foreground">{countryName(countryCode(c.worker_country))} → {countryName(countryCode(c.client_country))}</p><p className="mt-2 text-xs text-muted-foreground">FrustFreeOps · with a link to join</p></div>
            <p className="text-xs text-muted-foreground">Not included: names, the project title, amounts, descriptions, messages, states or cities.</p>
            <div className="flex gap-2"><Button size="sm" disabled={busy} onClick={() => void run("create")}>{busy ? "Creating…" : "Create public link"}</Button><Button size="sm" variant="outline" disabled={busy} onClick={() => setPreview(false)}>Cancel</Button></div></>
        : <Button size="sm" variant="outline" onClick={() => setPreview(true)}>Share Journey</Button>}
      {problem && <p role="alert" className="text-destructive">{problem}</p>}
    </div>
  );
}

export function ConnectionsList({ connections, onSelect, onExplore }: {
  connections: Connection[]; onSelect: (id: string) => void; onExplore: () => void;
}) {
  const { user, role } = useAuth();
  const { search } = useLocation();
  // The overview intentionally omits client IDs. Resolve them from the worker's
  // own projects and agreements only, so namesakes never share a card.
  const clients = useQuery({
    queryKey: ["my-client-ids", user?.id, connections.filter(c => c.kind === "task").map(c => c.task_id)],
    enabled: !!user && role === "worker",
    queryFn: async () => {
      const [assigned, agreements] = await Promise.all([
        supabase.from("tasks").select("id,client_id").eq("locked_by", user!.id),
        supabase.from("task_agreements").select("task_id,client_id").eq("worker_id", user!.id),
      ]);
      if (assigned.error || agreements.error) throw assigned.error || agreements.error;
      const ids = new Map<string, string>();
      assigned.data.forEach(t => ids.set(t.id, t.client_id));
      agreements.data.forEach(a => ids.set(a.task_id, a.client_id));
      return ids;
    },
  });
  const people = latestRelationships(connections, clients.data ?? new Map());
  return <Panel title="My Connections" collapsible>
    {clients.isError && <p role="status">Some repeat clients may appear separately. <button className="underline" onClick={() => void clients.refetch()}>Retry</button></p>}
    {clients.isLoading ? <p>Loading connections…</p> : !people.length ? <>
      <Empty>People you work with will appear here after hiring.</Empty>
      <Button size="sm" onClick={onExplore}>Explore</Button>
    </> : <ul className="space-y-2">{people.map(c => <li key={c.id} className={itemClass}>
      <button type="button" className="w-full text-left" onClick={() => onSelect(c.id)}>
        <strong className="break-words">{c.other_name}</strong> · {c.side === "client" ? "Professional" : "Client"}
        <span className="mt-1 block break-words text-sm text-muted-foreground">Latest project · {c.title}</span>
      </button>
      <div className="mt-3 flex flex-wrap gap-2">
        <Button asChild size="sm"><Link to={fromExplore(c.state === "agreement" ? agreementHref(c.task_id) : connectingProjectHref(c.task_id), search)}>
          {c.state === "agreement" ? "Open agreement" : "Open project"}
        </Link></Button>
        {c.side === "client" && c.other_id && <Button asChild size="sm" variant="outline"><Link to={"/workers/" + c.other_id}>View profile</Link></Button>}
      </div>
    </li>)}</ul>}
  </Panel>;
}

export function HistoryList({ connections, onSelect }: { connections: Connection[]; onSelect: (id: string) => void }) {
  const done = connections.filter(c => !isOpenState(c.state)), s = historyStats(connections);
  return (
    <Panel title="Connection History" eyebrow={`${s.completed} completed`} collapsible>
      <dl className="grid grid-cols-2 gap-2">{([["Projects completed", s.completed], ["Countries connected", s.countries], ["Domestic", s.domestic], ["International", s.international], ["Repeat relationships", s.repeat], ["Active connections", s.active]] as const).map(([label, value]) => <div key={label} className="rounded-lg border border-white/10 bg-white/[0.03] p-2.5"><dt className="text-xs text-muted-foreground">{label}</dt><dd className="mt-0.5 text-lg font-semibold tabular-nums">{value}</dd></div>)}</dl>
      {!done.length ? <Empty>Your global journey begins with your first project.</Empty> : <ul className="space-y-2">{done.map(c => <li key={c.id}><button type="button" className={itemClass} onClick={() => onSelect(c.id)}><p className="font-medium">{c.title}</p><p className="mt-0.5 text-xs text-muted-foreground">{c.other_name} · {locationName(c.other_country, c.other_state)} · {fullDate(c.at)}</p></button></li>)}</ul>}
    </Panel>
  );
}

export function TaskList({ tasks, total, onTask, onClose }: { tasks: GlobeTask[]; total: number; onTask: (id: string) => void; onClose?: () => void }) {
  return (
    <Panel title="Open tasks" eyebrow={`${tasks.length} of ${total}`} onClose={onClose}>
      {!total ? <Empty>No open opportunities right now.<br />Check back soon to discover new projects.</Empty> : !tasks.length ? <Empty>No tasks match your search and filters.</Empty>
        : <ul className="space-y-2">{tasks.map(t => <li key={t.id}><button type="button" className={itemClass} onClick={() => onTask(t.id)}><p className="font-medium">{t.title}</p><p className="mt-0.5 text-xs text-muted-foreground">{t.category} · {countryName(countryCode(t.country))} · {priceText(t)}</p>{t.awaiting_decision && <p className="mt-1 text-xs font-medium text-primary">Interest sent</p>}</button></li>)}</ul>}
    </Panel>
  );
}

const WITHDRAWAL_COLUMNS = "id,amount,currency,status,requested_at,completed_at,whop_transfer_id,whop_payout_id,wallet_restored_at,reconciliation_required,reversed_at";
/** Reads one of the worker's own withdrawals (row security refuses anyone else's). It never starts or changes one. */
export function useWithdrawal(id: string | null, userId: string | undefined) {
  return useQuery({
    queryKey: ["connecting-withdrawal", id, userId], enabled: Boolean(id && userId), refetchInterval: 30_000,
    queryFn: async () => { const { data, error } = await supabase.from("payout_requests").select(WITHDRAWAL_COLUMNS).eq("id", id!).eq("worker_id", userId!).maybeSingle(); if (error) throw error; return data as WithdrawalRow | null; },
  });
}
export function WithdrawalCard({ row, loading, country, onMinimise }: { row: WithdrawalRow | null | undefined; loading: boolean; country: string | null; onMinimise: () => void }) {
  if (loading) return <Panel title="Withdrawal" onClose={onMinimise}><p className="text-muted-foreground">Loading your withdrawal…</p></Panel>;
  if (!row) return <Panel title="Withdrawal not found" onClose={onMinimise}><p className="text-muted-foreground">This withdrawal does not belong to your account or no longer exists.</p><Button asChild size="sm"><Link to="/wallet">Return to Wallet</Link></Button></Panel>;
  const view = withdrawalView(row);
  return (
    <Panel title={view.tone === "moving" ? "Your earnings are on the move." : view.tone === "done" ? "Payout completed" : view.tone === "returned" ? "Returned to your wallet" : "Withdrawal under review"} eyebrow="Withdrawal" onClose={onMinimise}>
      <p className="text-3xl font-semibold tabular-nums text-primary">{money(row.amount)} <span className="text-sm font-medium uppercase text-muted-foreground">{row.currency ?? "usd"}</span></p>
      <p role="status" className="font-medium">{view.message}</p>
      <ol className="space-y-2">{view.steps.map(s => <li key={s.label} className={cn("flex items-center gap-2", s.done ? "text-foreground" : "text-muted-foreground")}>{s.done ? <CheckCircle2 className="h-4 w-4 text-primary" aria-hidden="true" /> : <CircleDot className="h-4 w-4 opacity-50" aria-hidden="true" />}{s.label}<span className="sr-only">{s.done ? " (confirmed)" : " (not confirmed yet)"}</span></li>)}</ol>
      <dl className="space-y-1.5 border-t border-white/10 pt-3"><Row label="Requested" value={fullDate(row.requested_at)} />{row.completed_at && view.tone === "done" && <Row label="Completed" value={fullDate(row.completed_at)} />}<Row label="Reference" value={<span className="font-mono text-xs">{row.id.slice(0, 8)}</span>} />{country && <Row label="Destination" value={countryName(country)} />}</dl>
      <p className="text-xs text-muted-foreground">Payout processed through FrustFreeOps using Whop. Any payout fee and the final amount received are confirmed by the payout provider and your bank. You can leave this page at any time; it does not affect your payout.</p>
      <div className="flex flex-wrap gap-2"><Button asChild size="sm"><Link to="/wallet">View Transaction</Link></Button><Button asChild size="sm" variant="outline"><Link to="/wallet">Return to Wallet</Link></Button><Button size="sm" variant="outline" onClick={onMinimise}>Minimise</Button></div>
    </Panel>
  );
}

export type Earning = { id: string; amount: number; gross_amount: number | null; commission_amount: number | null; created_at: string; title: string; client_country: string | null; worker_country: string | null; client_state?: string | null; worker_state?: string | null };
export function useEarning(id: string | null) {
  return useQuery({ queryKey: ["connecting-earning", id], enabled: Boolean(id), retry: false, queryFn: async () => { const { data, error } = await supabase.rpc("connecting_earning", { _id: id! }); if (error) throw error; return data as unknown as Earning; } });
}
export function EarningCard({ earning, loading, onExplore, onClose }: { earning: Earning | undefined; loading: boolean; onExplore: () => void; onClose: () => void }) {
  if (loading) return <Panel title="Earnings" onClose={onClose}><p className="text-muted-foreground">Loading your earnings…</p></Panel>;
  if (!earning) return <Panel title="Earning not found" onClose={onClose}><p className="text-muted-foreground">This wallet credit does not belong to your account.</p><Button asChild size="sm"><Link to="/wallet">View Wallet</Link></Button></Panel>;
  return (
    <Panel title={`You've earned ${money(earning.amount)}`} eyebrow="Earnings" onClose={onClose}>
      <p className="text-foreground/85">{earning.title}</p>
      <dl className="space-y-1.5 rounded-lg border border-primary/30 bg-primary/5 p-3">{earning.gross_amount !== null && <Row label="Project value" value={money(earning.gross_amount)} />}{earning.commission_amount !== null && <Row label="Professional platform fee" value={money(earning.commission_amount)} />}<Row label="Net earnings" value={money(earning.amount)} /></dl>
      <p className="flex items-center gap-2 font-medium"><BadgeCheck className="h-4 w-4 text-primary" aria-hidden="true" />Credited to your FrustFreeOps Wallet on {fullDate(earning.created_at)}.</p>
      {earning.client_country && <p className="text-xs text-muted-foreground">The lights travel from {countryName(countryCode(earning.client_country))}, where this project came from, to show the origin of the work. Payment itself is handled by FrustFreeOps.</p>}
      <div className="flex flex-wrap gap-2"><Button asChild size="sm"><Link to="/wallet">View Wallet</Link></Button><Button size="sm" variant="outline" onClick={onExplore}>Explore More Projects</Button></div>
    </Panel>
  );
}
