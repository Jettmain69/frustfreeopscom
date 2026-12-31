import { QUICK_REFRESH_MS } from "@/lib/refresh";
import { requiresSelection } from "@/lib/fixed-hiring";
import { ApplyAtPrice, HiringBadges } from "@/components/tasks/FixedHiring";
import { useBoardHiring } from "@/hooks/use-fixed-hiring";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate, useSearchParams } from "react-router-dom";
import { CalendarDays, CheckCircle2, EyeOff, LoaderCircle, Milestone as MilestoneIcon, RefreshCw, Search, ShieldCheck, Zap } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/auth-context";
import { toast } from "@/hooks/use-toast";
import { money } from "@/lib/currency";
import { postedAgo, searchSuggestions } from "@/lib/explorer";
import { useAiSuggestions } from "@/hooks/use-ai-suggestions";
import { AiSuggestionChips } from "@/components/app/AiSuggestionChips";
import { TASK_CATEGORIES, TASK_SORTS, URGENT_TAG, filterTasks, sortTasks, type TaskFilterValues, type TaskSort } from "@/lib/tasks";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DateRangePicker } from "@/components/ui/date-picker";
import { PriceBandSelect } from "@/components/tasks/PriceBandSelect";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ToastAction } from "@/components/ui/toast";
import { UserAvatar } from "./UserAvatar";
import { PresenceDot } from "./WorkerCard";
import { hourlyLabel, isHourly } from "@/lib/hourly";
import { TaskPublicPlan } from "@/components/milestones/TaskPublicPlan";
import { usePayoutGate } from "@/hooks/use-payout-gate";
import { PayoutSetupNotice } from "./PayoutSetupNotice";
import { PostExpiryCountdown } from "@/components/tasks/PostExpiryCountdown";
import { postExpiresAt } from "@/lib/tasks";
import { Repeat } from "lucide-react";
import { recurrenceLabel } from "@/lib/client-tools";

type BoardTask = {
  id: string; title: string; description: string; category: string; price: number; deadline: string | null; created_at: string; tags: string[] | null;
  client_name: string; client_avatar_url: string | null; is_funded: boolean; awaiting_decision: boolean; declined?: boolean; client_last_seen_at?: string | null; urgent?: boolean; has_plan?: boolean; recurring?: { frequency: string; interval_days: number } | null; pricing_type?: string; hourly_rate?: number | null; max_hours?: number | null;
};

const SORTS = TASK_SORTS.filter(option => option.value !== "default");
const fullDate = (v: string) => new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(new Date(v));
const emptyBox = "rounded-lg border border-dashed border-border p-8 text-center text-sm text-muted-foreground";

/** The shared task explorer: one grid with search, filters and sorting kept in the URL. */
export function TaskBoard({ fast }: { fast?: boolean }) {
  const { role, user, profile } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { requirePayout } = usePayoutGate();
  const { data, isLoading, error, refetch, isFetching } = useQuery({
    queryKey: ["open-task-board", !!fast],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("open_task_board", { _fast: !!fast });
      if (error) throw error;
      return data as unknown as BoardTask[];
    },
    refetchInterval: QUICK_REFRESH_MS,
  });
  const [params, setParams] = useSearchParams();
  const [confirming, setConfirming] = useState<BoardTask | null>(null);
  const [sending, setSending] = useState(false);
  const [details, setDetails] = useState<BoardTask | null>(null);
  const [expiredIds, setExpiredIds] = useState<Set<string>>(() => new Set());
  const expirePost = async (id: string) => {
    setExpiredIds(previous => new Set(previous).add(id));
    setDetails(previous => previous?.id === id ? null : previous);
    setConfirming(previous => previous?.id === id ? null : previous);
    const { error } = await supabase.rpc("expire_dashtask_posts");
    if (error) toast({ variant: "destructive", title: "Expired post cleanup will retry", description: "The post is no longer available. The next scheduled check will finish saving its expiry." });
    void queryClient.invalidateQueries({ queryKey: ["open-task-board"] });
  };
  // Tasks this worker marked "not interested"; the server leaves them out of the feed.
  const hidden = useQuery({
    queryKey: ["hidden-tasks", user?.id],
    enabled: role === "worker" && Boolean(user),
    queryFn: async () => { const { count, error } = await supabase.from("hidden_tasks").select("task_id", { count: "exact", head: true }).eq("worker_id", user!.id); if (error) throw error; return count ?? 0; },
  });
  const refreshBoard = () => { void queryClient.invalidateQueries({ queryKey: ["open-task-board"] }); void queryClient.invalidateQueries({ queryKey: ["hidden-tasks"] }); };
  const unhide = async (taskId?: string) => {
    if (!user) return;
    const query = supabase.from("hidden_tasks").delete().eq("worker_id", user.id);
    const { error: failed } = await (taskId ? query.eq("task_id", taskId) : query);
    if (failed) toast({ variant: "destructive", title: "Hidden tasks could not be restored" });
    refreshBoard();
  };
  const hide = async (task: BoardTask) => {
    if (!user) return;
    const { error: failed } = await supabase.from("hidden_tasks").insert({ worker_id: user.id, task_id: task.id });
    if (failed) { toast({ variant: "destructive", title: "Could not hide this task", description: failed.message }); return; }
    setDetails(null);
    toast({ title: "Task hidden", description: `"${task.title}" won't show in your lists.`, action: <ToastAction altText="Undo hiding this task" onClick={() => void unhide(task.id)}>Undo</ToastAction> });
    refreshBoard();
  };

  const q = params.get("q") ?? "";
  const filters: TaskFilterValues = {
    search: q,
    category: (TASK_CATEGORIES as readonly string[]).includes(params.get("category") ?? "") ? (params.get("category") as TaskFilterValues["category"]) : "all",
    minPrice: "",
    maxPrice: "",
    priceBand: params.get("band") ?? "",
    dueFrom: params.get("from") ?? "",
    dueTo: params.get("to") ?? "",
  };
  const sort: TaskSort = SORTS.some(option => option.value === params.get("sort")) ? (params.get("sort") as TaskSort) : "newest";
  const setParam = (key: string, value: string, empty = "") => setParams(prev => { const next = new URLSearchParams(prev); if (!value || value === empty) next.delete(key); else next.set(key, value); return next; }, { replace: true });
  const FILTER_KEYS = ["q", "category", "band", "from", "to", "sort"];
  const filtersActive = FILTER_KEYS.some(key => params.has(key));
  const clearAll = () => setParams(prev => { const next = new URLSearchParams(prev); FILTER_KEYS.forEach(key => next.delete(key)); return next; }, { replace: true });
  const setDeadlineRange = (from: string, to: string) => setParams(prev => { const next = new URLSearchParams(prev); if (from) next.set("from", from); else next.delete("from"); if (to) next.set("to", to); else next.delete("to"); return next; }, { replace: true });

  const all = (data ?? []).filter(task => !expiredIds.has(task.id));
  const hiring = useBoardHiring(all.filter(t => !isHourly(t) && requiresSelection(t.price)).map(t => t.id));
  const shown = sortTasks(filterTasks(all, filters), sort);
  // AI keywords follow what is typed (and the worker's own skills); the open tasks' tags are only the fallback.
  const ai = useAiSuggestions("task_search", q, { context: [profile?.skills?.length ? `My skills: ${profile.skills.join(", ")}` : "", all.length ? `Tags on open tasks: ${searchSuggestions(all, "", 15).join(", ")}` : ""].filter(Boolean).join(". ") });
  const suggestions = ai.failed ? searchSuggestions(all, q) : ai.suggestions;

  const sendInterest = async () => {
    if (!confirming || sending) return;
    setSending(true);
    const { error: failed } = await supabase.rpc("start_task_negotiation", { _task_id: confirming.id });
    setSending(false);
    if (failed) { toast({ variant: "destructive", title: "Could not send your interest", description: failed.message }); void refetch(); return; }
    setConfirming(null);
    toast({ title: "Interest sent", description: "The client will review your profile and accept or decline. There's no time limit." });
    void queryClient.invalidateQueries({ queryKey: ["open-task-board"] });
    navigate("/dashboard?tab=activity");
  };

  const controls = <><PayoutSetupNotice /><div className="mb-6 rounded-lg border border-border bg-card p-4 sm:p-5">
    <div className="flex flex-wrap gap-3">
      <div className="relative min-w-56 flex-1">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
        <Input className="search-outline pl-9" type="search" placeholder="Search by title, description, category or tag" aria-label="Search tasks" value={q} onChange={e => setParam("q", e.target.value)} />
      </div>
      <Button variant="outline" disabled={isFetching} onClick={() => void refetch()}><RefreshCw className={isFetching ? "h-4 w-4 animate-spin" : "h-4 w-4"} aria-hidden="true" />{isFetching ? "Refreshing…" : "Refresh"}</Button>
    </div>
    <AiSuggestionChips className="mt-3" suggestions={suggestions} loading={ai.loading} onPick={word => setParam("q", word)} />
    <div className="mt-4 grid gap-4 border-t border-border pt-4 sm:grid-cols-2 lg:grid-cols-4 lg:items-end">
      <div className="space-y-2"><Label htmlFor="explore-category">Category</Label>
        <Select value={filters.category} onValueChange={v => setParam("category", v, "all")}><SelectTrigger id="explore-category"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">All categories</SelectItem>{TASK_CATEGORIES.map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent></Select></div>
      <div className="space-y-2"><Label htmlFor="explore-band">Price range</Label><PriceBandSelect id="explore-band" value={filters.priceBand ?? ""} onChange={v => setParam("band", v)} /></div>
      <div className="space-y-2"><Label htmlFor="explore-due">Deadline between</Label><DateRangePicker id="explore-due" from={filters.dueFrom ?? ""} to={filters.dueTo ?? ""} onChange={setDeadlineRange} placeholder="Any deadline" /></div>
      <div className="space-y-2"><Label htmlFor="explore-sort">Sort by</Label>
        <Select value={sort} onValueChange={v => setParam("sort", v, "newest")}><SelectTrigger id="explore-sort"><SelectValue /></SelectTrigger><SelectContent>{SORTS.map(option => <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>)}</SelectContent></Select></div>
    </div>
    <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
      <p className="text-sm text-muted-foreground" aria-live="polite">{isLoading ? "Loading tasks…" : `${shown.length} of ${all.length} open ${all.length === 1 ? "task" : "tasks"}`}</p>
      <div className="flex flex-wrap gap-2">
        {(hidden.data ?? 0) > 0 && <Button variant="ghost" size="sm" onClick={() => void unhide()}>Restore {hidden.data} hidden {hidden.data === 1 ? "task" : "tasks"}</Button>}
        {filtersActive && <Button variant="ghost" size="sm" onClick={clearAll}>Clear search and filters</Button>}
        <Button size="sm" className="search-outline" disabled={isFetching} onClick={() => { void refetch(); document.getElementById("task-results")?.scrollIntoView({ behavior: "smooth", block: "start" }); }}><Search className="h-4 w-4" aria-hidden="true" />Search</Button>
      </div>
    </div>
    <div id="task-results" className="scroll-mt-24" />
  </div></>;

  if (isLoading) return <LoaderCircle className="h-6 w-6 animate-spin text-primary" aria-label="Loading tasks" />;
  const loadProblem = error ? (/payout verification/i.test((error as { message?: string }).message ?? "") ? "Complete payout verification to see open tasks here." : "Tasks could not be loaded. Please refresh.") : "";
  if (error && fast) return <>{controls}<p role="alert" className="text-sm text-destructive">{loadProblem}</p></>;
  if (!all.length && fast) return <>{controls}<p className={emptyBox}>No urgent tasks are open right now.</p></>;
  if (!shown.length && fast) return <>{controls}<p className={emptyBox}>No tasks match your search and filters.</p></>;
  const noMatches = !loadProblem && !shown.length && filtersActive;
  if (!shown.length) return <>{controls}{loadProblem
    ? <p role="alert" className="text-sm text-destructive">{loadProblem}</p>
    : <p className={emptyBox}>{noMatches ? "No tasks match your search and filters." : "No tasks yet"}</p>}</>;
  const workerActions = (t: BoardTask) => role === "worker" && (
    !isHourly(t) && requiresSelection(t.price) && !hiring.data ? <p>{hiring.isError ? "Refresh to load application details." : "Loading…"}</p>
    : hiring.data?.[t.id] ? <ApplyAtPrice key={t.id} task={t} hiring={hiring.data[t.id]} />
    : t.awaiting_decision
    ? <p className="text-sm font-medium text-primary">Interest sent · awaiting the client's decision</p>
    : t.declined ? <p className="text-sm font-medium text-muted-foreground">The client declined your interest in this task</p>
    : <div className="flex flex-wrap gap-2">
        <Button size="sm" onClick={() => { if (!requirePayout()) return; setDetails(null); setConfirming(t); }}><CheckCircle2 aria-hidden="true" />I'm Interested</Button>
        <Button size="sm" variant="outline" onClick={() => void hide(t)}><EyeOff aria-hidden="true" />Not Interested</Button>
      </div>);
  const poster = (t: BoardTask) => <div className="flex min-w-0 items-center gap-3">
    <UserAvatar name={t.client_name} path={t.client_avatar_url} className="h-10 w-10" />
    <div className="min-w-0">
      <p className="truncate text-sm font-semibold">{t.client_name}</p>
      <p className="text-xs text-muted-foreground"><time dateTime={t.created_at} title={fullDate(t.created_at)}>{postedAgo(t.created_at)}</time></p>
      {role === "worker" && <PresenceDot lastSeen={t.client_last_seen_at ?? null} />}
    </div>
  </div>;
  const priceText = (t: BoardTask) => isHourly(t) ? hourlyLabel(t) : money(t.price);
  // An hourly task is not paid up front: the client's card is authorised and charged for the approved hours at the end.
  const funded = (t: BoardTask) => isHourly(t) ? <Badge variant="outline" className="shrink-0 gap-1 border-primary/30 bg-primary/10 text-primary"><ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />Hourly · card authorised</Badge> : t.is_funded && <Badge variant="outline" className="shrink-0 gap-1 border-primary/30 bg-primary/10 text-primary"><ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />Project funded</Badge>;
  const due = (t: BoardTask) => {
    const expiry = postExpiresAt(t);
    return <div className="space-y-1"><p className="inline-flex items-center gap-1.5 text-sm text-muted-foreground"><CalendarDays className="h-4 w-4 shrink-0" aria-hidden="true" />{t.deadline ? `${isHourly(t) ? "Deliver by" : "Due"} ${fullDate(t.deadline)}` : "No deadline"}</p>{expiry && <p className="text-xs text-muted-foreground">Time left to claim listing</p>}{expiry && <PostExpiryCountdown expiresAt={expiry} onExpire={() => void expirePost(t.id)} />}</div>;
  };
  return (<>{controls}
    {loadProblem && <p role="alert" className="mb-6 text-sm text-destructive">{loadProblem}</p>}
    {noMatches && <p className="mb-6 text-sm text-muted-foreground">No tasks match your search and filters.</p>}
    <ul className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
      {shown.map(t => (
        <li key={t.id} className="min-w-0">
          <article className="flex h-full flex-col rounded-lg border border-border bg-card p-5">
            <div className="flex items-start justify-between gap-3">{poster(t)}{funded(t)}</div>
            {fast && t.urgent && <Badge className="mt-4 w-fit gap-1"><Zap className="h-3 w-3" aria-hidden="true" />{URGENT_TAG}</Badge>}
            {hiring.data?.[t.id] && <HiringBadges call={hiring.data[t.id].call} />}
            {t.recurring && <Badge variant="outline" className="mt-3 w-fit gap-1 border-primary/30 text-primary"><Repeat className="h-3 w-3" aria-hidden="true" />Recurring · {recurrenceLabel(t.recurring.frequency, t.recurring.interval_days)}</Badge>}
            <h3 className={fast && t.urgent ? "mt-2 break-words text-lg font-semibold" : "mt-4 break-words text-lg font-semibold"}>{t.title}</h3>
            <p className="mt-2 line-clamp-4 whitespace-pre-wrap break-words text-sm leading-6 text-muted-foreground">{t.description}</p>
            <button type="button" onClick={() => setDetails(t)} className="mt-1 self-start text-sm font-medium text-primary underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">View full details</button>
            {!!t.tags?.length && <div className="mt-3 flex flex-wrap gap-2">{t.tags.slice(0, 4).map(tag => <Badge key={tag} variant="secondary">{tag}</Badge>)}</div>}
            {t.has_plan && <button type="button" onClick={() => setDetails(t)} className="mt-3 inline-flex items-center gap-1.5 self-start rounded-md border border-primary/30 bg-primary/10 px-2.5 py-1 text-xs font-medium text-primary hover:bg-primary/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"><MilestoneIcon className="h-3.5 w-3.5" aria-hidden="true" />View milestones</button>}
            <div className="mt-auto space-y-3 pt-5">
              <div className="space-y-1 border-t border-border pt-4"><p className="text-xl font-semibold text-primary">{priceText(t)}</p>{due(t)}</div>
              {workerActions(t)}
            </div>
          </article>
        </li>
      ))}
    </ul>
    <Dialog open={details !== null} onOpenChange={open => { if (!open) setDetails(null); }}>
      <DialogContent className="workspace-theme max-h-[85vh] overflow-y-auto border-border bg-card text-card-foreground sm:max-w-2xl">
        {details && <>
          <DialogHeader><DialogTitle className="break-words pr-6">{details.title}</DialogTitle><DialogDescription>{details.category}</DialogDescription></DialogHeader>
          <div className="flex flex-wrap items-center justify-between gap-3">{poster(details)}{funded(details)}</div>
          <p className="whitespace-pre-wrap break-words text-sm leading-6 text-muted-foreground">{details.description}</p>
          {!!details.tags?.length && <div className="flex flex-wrap gap-2">{details.tags.map(tag => <Badge key={tag} variant="secondary">{tag}</Badge>)}</div>}
          {hiring.data?.[details.id] && <HiringBadges call={hiring.data[details.id].call} />}
          {details.recurring && <p className="flex items-start gap-2 rounded-md border border-primary/30 bg-primary/5 p-3 text-sm"><Repeat className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" /><span><strong>Recurring project · {recurrenceLabel(details.recurring.frequency, details.recurring.interval_days)}.</strong> The client posts this work on a schedule. Each posting is its own paid project with its own deadline, so taking this one covers this posting only.</span></p>}
          {details.has_plan && <TaskPublicPlan taskId={details.id} />}
          <div className="flex flex-wrap items-center justify-between gap-4 border-t border-border pt-4">
            <div className="space-y-1"><p className="text-xl font-semibold text-primary">{priceText(details)}</p>{due(details)}</div>
            {workerActions(details)}
          </div>
        </>}
      </DialogContent>
    </Dialog>
    <Dialog open={confirming !== null} onOpenChange={open => { if (!open && !sending) setConfirming(null); }}>
      <DialogContent className="workspace-theme border-border bg-card text-card-foreground sm:max-w-lg">
        <DialogHeader><DialogTitle>Confirm your interest</DialogTitle><DialogDescription>Are you 100% sure you can complete "{confirming?.title}" as described and deliver it within the deadline?</DialogDescription></DialogHeader>
        {confirming && isHourly(confirming) && <div className="space-y-2"><p>{hourlyLabel(confirming)}</p><p>Deliver by {confirming.deadline ? fullDate(confirming.deadline) : "Not yet agreed"}</p><p>{confirming.description}</p></div>}
        <DialogFooter><Button variant="outline" disabled={sending} onClick={() => setConfirming(null)}>No</Button><Button disabled={sending} onClick={() => void sendInterest()}>{sending ? "Sending…" : "Yes"}</Button></DialogFooter>
      </DialogContent>
    </Dialog></>
  );
}
