import { Component, Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Link, Navigate, useSearchParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Filter, GitBranch, List, LoaderCircle, LocateFixed, Maximize, Minimize, Minus, Pause, Play, Plus, RefreshCw, Search, Settings2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/auth-context";
import { AppHeader } from "@/components/app/AppHeader";
import { Button } from "@/components/ui/button";
import { toast } from "@/hooks/use-toast";
import { useConnectingFlags, useConnectingOverview } from "@/hooks/use-connecting";
import { workerPayoutVerified } from "@/lib/payouts";
import { priceBandByKey, priceInBand } from "@/lib/tasks";
import { COUNTRIES, EMPTY_FILTERS, MARKER_COLORS, STATE_META, countryCode, countryName, connectionJourney, locationLatLng, filterConnectionLines, filterGlobeTasks, filtersActive, isOpenState, isUuid, latLngToVec, parseView, vecToLatLng, type Connection, type ConnectionLineFilters, type ConnectionState, type ConnectingView, type GlobeFilters, type GlobeTask, type Vec3 } from "@/lib/connecting/geo";
import { CosmicBackground } from "@/components/connecting/CosmicBackground";
import { webglAvailable } from "@/components/connecting/land";
import { ConnectionLinesPanel, FiltersPanel, Legend, SettingsPanel, loadSettings, saveSettings, type GlobeSettings } from "@/components/connecting/controls";
import { priceText, ConnectionCard, ConnectionsList, CountryCard, EarningCard, HistoryList, MyTaskCard, Panel, TaskCard, TaskList, WithdrawalCard, useEarning, useWithdrawal } from "@/components/connecting/panels";
import type { GlobeApi, GlobeArc, GlobeMarker, GlobeRipple, GlobeSelection } from "@/components/connecting/GlobeScene";
import { cn } from "@/lib/utils";
import { clearIntent, loadIntent, markIntentResumed } from "@/lib/intent";

// The 3D libraries load only when this page opens, so no other screen carries them.
const GlobeScene = lazy(() => import("@/components/connecting/GlobeScene"));
const TABS: { id: ConnectingView; label: string }[] = [{ id: "my-connections", label: "My Connections" }, { id: "history", label: "History" }];
const CLUSTER_FROM = 7, MAX_ARCS = 40;

/** If the 3D scene fails for any reason, the list keeps working and nothing else on the page is lost. */
class GlobeBoundary extends Component<{ onFail: () => void; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch() { this.props.onFail(); }
  render() { return this.state.failed ? null : this.props.children; }
}

export default function Connecting() {
  const { user, role, loading } = useAuth();
  const flags = useConnectingFlags();
  // With Connecting switched off the member is sent on below; the one automatic return still counts as used, so the homepage stops redirecting.
  const off = Boolean(user) && !flags.loading && !flags.enabled;
  useEffect(() => { if (off) markIntentResumed(); }, [off]);
  if (loading || (user && flags.loading)) return <main className="workspace-theme flex min-h-screen items-center justify-center bg-background"><LoaderCircle className="h-6 w-6 animate-spin text-primary" aria-label="Loading" /></main>;
  if (!user) return <Navigate to="/auth" replace />;
  // Switched off by the team: every other section keeps working without it.
  if (!flags.enabled) return <Navigate to={role === "client" ? "/dashboard" : "/home"} replace />;
  return <main className="workspace-theme connecting-page min-h-screen"><AppHeader immersive /><Workspace effectsAllowed={flags.effects} maintenance={flags.maintenance} /></main>;
}

function Workspace({ effectsAllowed, maintenance }: { effectsAllowed: boolean; maintenance: boolean }) {
  const { user, role, profile, teamRole, viewOnly } = useAuth();
  const [params, setParams] = useSearchParams();
  const queryClient = useQueryClient();
  const { data, isLoading, error } = useConnectingOverview(!maintenance);
  const [settings, setSettings] = useState<GlobeSettings>(loadSettings);
  const [openPanel, setOpenPanel] = useState<null | "filters" | "settings" | "lines">(null);
  const [hover, setHover] = useState<string | null>(null);
  const [resting, setResting] = useState(false);
  const [webgl, setWebgl] = useState(webglAvailable);
  const [nonce, setNonce] = useState(0);
  // Replay is a visual only: it redraws the stored connection's arc and never writes anything.
  const [replay, setReplay] = useState<{ id: string | null; n: number; playing: boolean }>({ id: null, n: 0, playing: false });
  const replayTimer = useRef<number>();
  const [manual, setManual] = useState<{ lat: number; lng: number; key: string } | null>(null);
  const [minimised, setMinimised] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const stage = useRef<HTMLElement>(null), api = useRef<GlobeApi | null>(null), restTimer = useRef<number>();
  // A team-only account browses the open tasks as a worker would, without any way to send interest.
  const isWorker = role === "worker" || viewOnly;

  const view = parseView(params.get("view"));
  const patch = useCallback((changes: Record<string, string | null>) => setParams(prev => { const next = new URLSearchParams(prev); for (const [k, v] of Object.entries(changes)) { if (v) next.set(k, v); else next.delete(k); } return next; }, { replace: true }), [setParams]);
  const taskId = params.get("task"), countrySel = countryCode(params.get("country")), connectionId = params.get("connection");
  const transaction = isUuid(params.get("transaction")) ? params.get("transaction") : null, published = isUuid(params.get("published")) ? params.get("published") : null;
  const listOpen = params.get("list") === "1", live = params.get("live") === "1";
  const filters: GlobeFilters = useMemo(() => ({ q: params.get("q") ?? "", category: params.get("category") ?? "", type: (["fixed", "hourly"].includes(params.get("type") ?? "") ? params.get("type") : "") as GlobeFilters["type"], scope: (["domestic", "international"].includes(params.get("scope") ?? "") ? params.get("scope") : "") as GlobeFilters["scope"], country: countryCode(params.get("in")) ?? "", band: params.get("band") ?? "", mine: params.get("mine") === "1", recent: params.get("recent") === "1" }), [params]);
  const setFilters = (f: GlobeFilters) => patch({ q: f.q || null, category: f.category || null, type: f.type || null, scope: f.scope || null, in: f.country || null, band: f.band || null, mine: f.mine ? "1" : null, recent: f.recent ? "1" : null });
  const lineFilters: ConnectionLineFilters = useMemo(() => ({ hiddenStates: (params.get("hideStates") ?? "").split(",").filter((s): s is ConnectionState => Object.prototype.hasOwnProperty.call(STATE_META, s)) }), [params]);
  const linesFiltered = Boolean(lineFilters.hiddenStates.length);
  const setLineFilters = (f: ConnectionLineFilters) => patch({ hideStates: f.hiddenStates.join(",") || null });
  const select = useCallback((s: GlobeSelection | null) => { setNonce(n => n + 1); patch({ task: s?.type === "task" ? s.id : null, country: s?.type === "country" ? s.id : null, connection: s?.type === "connection" ? s.id : null, live: null }); }, [patch]);

  const myCountry = countryCode(data?.country);
  const myState = data?.state;
  const allTasks = useMemo(() => data?.tasks ?? [], [data]), myTasks = useMemo(() => data?.my_tasks ?? [], [data]), connections = useMemo(() => data?.connections ?? [], [data]);
  const tasks = useMemo(() => filterGlobeTasks(allTasks, filters, myCountry, (price, key) => { const band = priceBandByKey(key); return band ? priceInBand(price, band) : true; }), [allTasks, filters, myCountry]);
  const selectedTask = isWorker ? allTasks.find(t => t.id === taskId) : undefined, myTask = !isWorker ? myTasks.find(t => t.id === taskId) : undefined;
  const selectedConnection = connections.find(c => c.id === connectionId)
    ?? (!selectedTask && !myTask && taskId ? connections.find(c => c.kind === "task" && c.task_id === taskId) : undefined);
  // A task chosen on the public globe before registering: its public number is turned back into the task only if it is still public.
  const publicId = isUuid(params.get("public")) ? params.get("public") : null;
  const [intentTask, setIntentTask] = useState(() => loadIntent()?.task ?? null);
  const resolved = useQuery({
    queryKey: ["resolve-public-task", publicId, user?.id], enabled: Boolean(publicId) && isWorker, retry: false,
    queryFn: async () => { const { data: id, error: failed } = await supabase.rpc("resolve_public_task", { _public_id: publicId! }); if (failed) throw failed; return (id as string | null) ?? null; },
  });
  // Arriving here is the one automatic return; after it only the "continue" link remains. Interest is never sent for the member.
  useEffect(() => { markIntentResumed(); }, []);
  const resolvedTask = resolved.data ?? null, resolvedDone = resolved.isFetched;
  useEffect(() => {
    if (!publicId || !resolvedDone) return;
    if (resolvedTask) { setNonce(n => n + 1); patch({ public: null, task: resolvedTask, view: null, list: null }); }
    else { clearIntent(); setIntentTask(null); }
  }, [publicId, resolvedDone, resolvedTask, patch]);
  const withdrawal = useWithdrawal(view === "withdrawal" ? transaction : null, user?.id), earning = useEarning(view === "earnings" ? transaction : null);

  // Back from paying for a new task: wait for the payment provider's confirmation, then show the task. Nothing is assumed paid.
  const post = useQuery({
    queryKey: ["connecting-published", published], enabled: Boolean(published),
    queryFn: async () => { const { data: row, error: failed } = await supabase.from("pending_task_posts").select("task_id,status").eq("id", published!).maybeSingle(); if (failed) throw failed; return row; },
    refetchInterval: q => (q.state.data?.task_id || q.state.dataUpdateCount > 40 ? false : 3000),
  });
  const publishedTask = post.data?.task_id ?? null;
  const [slowPayment, setSlowPayment] = useState(false);
  useEffect(() => { if (!published) return; setSlowPayment(false); const id = window.setTimeout(() => setSlowPayment(true), 120_000); return () => window.clearTimeout(id); }, [published]);
  useEffect(() => {
    if (!publishedTask) return;
    void queryClient.invalidateQueries({ queryKey: ["connecting-overview"] });
    setNonce(n => n + 1); patch({ published: null, task: publishedTask, live: "1", view: null });
  }, [publishedTask, patch, queryClient]);

  // A client hears about each new interested worker once; the real notification is the existing one.
  const known = useRef<Set<string> | null>(null);
  useEffect(() => {
    if (!data || isWorker) return;
    const interests = data.connections.filter(c => c.kind === "interest");
    if (known.current) for (const c of interests) if (!known.current.has(c.id)) toast({ title: `New connection from ${countryName(countryCode(c.other_country))}.`, description: c.title });
    known.current = new Set(interests.map(c => c.id));
  }, [data, isWorker]);

  useEffect(() => { saveSettings(settings); }, [settings]);
  useEffect(() => { const on = () => setFullscreen(Boolean(document.fullscreenElement)); document.addEventListener("fullscreenchange", on); return () => { document.removeEventListener("fullscreenchange", on); window.clearTimeout(restTimer.current); window.clearTimeout(replayTimer.current); }; }, []);
  useEffect(() => { setMinimised(false); }, [transaction, view]);

  const scene = useMemo(() => {
    const markers: GlobeMarker[] = [], arcs: GlobeArc[] = [], ripples: GlobeRipple[] = [];
    let hub: Vec3 | null = null;
    const vec = (p: [number, number], r = 1.012): Vec3 => latLngToVec(p[0], p[1], r);
    const me = locationLatLng(myCountry, myState, "me");
    if (me) markers.push({ id: "me", kind: isWorker ? "worker" : "client", lat: me[0], lng: me[1], color: isWorker ? MARKER_COLORS.worker : MARKER_COLORS.client, label: "You", select: { type: "country", id: myCountry! } });

    if (view === "withdrawal") {
      if (me && withdrawal.data) {
        hub = latLngToVec(Math.max(-55, Math.min(72, me[0] + 26)), me[1] - 20, 1.5);
        const tone = STATE_META.completed.color;
        arcs.push({ id: "payout", from: hub, to: vec([me[0], me[1]]), color: tone, style: withdrawal.data.wallet_restored_at ? "suspended" : "stream" });
        ripples.push({ id: "payout", lat: me[0], lng: me[1], color: MARKER_COLORS.hub });
      }
      return { markers, arcs, ripples, hub };
    }
    if (view === "earnings") {
      const e = earning.data, from = e ? locationLatLng(e.client_country, e.client_state, `e:${e.id}`) : null, to = e ? locationLatLng(e.worker_country, e.worker_state, `w:${e.id}`) : null;
      if (from && to) { arcs.push({ id: "earning", from: vec(from), to: vec(to), color: STATE_META.completed.color, style: "stream" }); markers.push({ id: "origin", kind: "client", lat: from[0], lng: from[1], color: MARKER_COLORS.client, label: "Project origin", select: { type: "country", id: countryCode(e!.client_country)! } }); ripples.push({ id: "earning", lat: to[0], lng: to[1], color: MARKER_COLORS.hub }); }
      return { markers, arcs, ripples, hub };
    }

    const candidates: Connection[] = view === "history" ? (selectedConnection && !isOpenState(selectedConnection.state) ? [selectedConnection] : connections.filter(c => !isOpenState(c.state))) : connections.filter(c => isOpenState(c.state));
    const shown = filterConnectionLines(candidates, lineFilters);
    const focusTask = myTask?.id ?? selectedTask?.id ?? null;
    shown.slice(0, MAX_ARCS).forEach(c => {
      const { from: w, to: t } = connectionJourney(c);
      if (!w || !t) return; // a missing country keeps the connection in the lists only
      const selected = c.id === connectionId, dim = Boolean((connectionId && !selected) || (focusTask && c.task_id !== focusTask));
      arcs.push({ id: c.id, from: vec(w), to: vec(t), color: STATE_META[c.state].color, style: STATE_META[c.state].style, selected, dim, select: { type: "connection", id: c.id }, replay: replay.id === c.id ? replay.n : 0 });
      if (!isWorker) markers.push({ id: `w:${c.id}`, kind: "worker", lat: w[0], lng: w[1], color: MARKER_COLORS.worker, dim, select: { type: "connection", id: c.id } });
      else if (c.kind === "task") markers.push({ id: `c:${c.id}`, kind: "client", lat: t[0], lng: t[1], color: MARKER_COLORS.client, dim, select: { type: "connection", id: c.id } });
      if (selected && c.state === "completed") { ripples.push({ id: `rw:${c.id}`, lat: w[0], lng: w[1], color: MARKER_COLORS.hub }, { id: `rt:${c.id}`, lat: t[0], lng: t[1], color: MARKER_COLORS.hub }); }
    });

    if (view !== "history") {
      if (isWorker) {
        const groups = new Map<string, GlobeTask[]>();
        for (const t of tasks) { const code = countryCode(t.country); if (code) groups.set(code, [...(groups.get(code) ?? []), t]); }
        for (const [code, list] of groups) {
          // A busy country shows one counted marker until it is opened; nothing is hidden from the list.
          if (list.length >= CLUSTER_FROM && countrySel !== code && !list.some(t => t.id === taskId)) { const c = COUNTRIES[code]; markers.push({ id: `k:${code}`, kind: "task", lat: c[0] + c[3] * 0.4, lng: c[1], color: MARKER_COLORS.task, label: `${list.length} tasks`, select: { type: "country", id: code } }); continue; }
          for (const t of list) { const p = locationLatLng(code, t.state, t.id)!; markers.push({ id: t.id, kind: "task", lat: p[0], lng: p[1], color: MARKER_COLORS.task, dim: Boolean(connectionId || (taskId && taskId !== t.id)), label: t.id === taskId ? t.title.slice(0, 28) : undefined, select: { type: "task", id: t.id } }); if (t.id === taskId) ripples.push({ id: t.id, lat: p[0], lng: p[1], color: MARKER_COLORS.task }); }
        }
      } else for (const t of myTasks) {
        const p = locationLatLng(myCountry, t.state ?? myState, t.id); if (!p) continue;
        markers.push({ id: t.id, kind: "task", lat: p[0], lng: p[1], color: MARKER_COLORS.task, dim: Boolean(taskId && taskId !== t.id), label: t.interest_count ? `${t.interest_count} interested` : undefined, select: { type: "task", id: t.id } });
        if (t.id === taskId) ripples.push({ id: t.id, lat: p[0], lng: p[1], color: MARKER_COLORS.task });
      }
    }
    return { markers, arcs, ripples, hub };
  }, [view, myCountry, myState, isWorker, withdrawal.data, earning.data, connections, selectedConnection, connectionId, tasks, myTasks, myTask, selectedTask, taskId, countrySel, replay.id, replay.n, lineFilters]);

  const focus = useMemo(() => {
    const at = (p: [number, number] | null | undefined, key: string, close = false, regional = false) => (p ? { lat: p[0], lng: p[1], key, close, regional } : null);
    const centre = (code: string | null) => (code ? ([COUNTRIES[code][0], COUNTRIES[code][1]] as [number, number]) : null);
    if (view === "withdrawal" || view === "earnings") return at(centre(myCountry), `${view}:${transaction}`);
    if (selectedConnection) {
      // With both ends known, look at the middle of the route so the whole journey is in view.
      const { from: w, to: t, sameState } = connectionJourney(selectedConnection);
      if (w && t) { const a = latLngToVec(w[0], w[1]), b = latLngToVec(t[0], t[1]), mid: Vec3 = [a[0] + b[0], a[1] + b[1], a[2] + b[2]]; if (Math.hypot(...mid) > 0.2) return at(vecToLatLng(mid), `c:${selectedConnection.id}:${nonce}`, sameState, sameState); }
      return at(w ?? t, `c:${selectedConnection.id}:${nonce}`);
    }
    if (selectedTask) return at(locationLatLng(selectedTask.country, selectedTask.state, selectedTask.id), `t:${selectedTask.id}:${nonce}`, true);
    if (myTask) return at(locationLatLng(myCountry, myTask.state ?? myState, myTask.id), `t:${myTask.id}:${nonce}`, true);
    if (countrySel) return at(centre(countrySel), `k:${countrySel}:${nonce}`, true);
    return manual ?? at(centre(myCountry) ?? [15, 22], "home");
  }, [view, transaction, myCountry, myState, selectedConnection, selectedTask, myTask, countrySel, isWorker, nonce, manual]);

  const canReplay = Boolean(webgl && !maintenance && selectedConnection && countryCode(selectedConnection.worker_country) && countryCode(selectedConnection.client_country));
  const startReplay = () => {
    if (!selectedConnection) return;
    setNonce(n => n + 1);
    setReplay(r => ({ id: selectedConnection.id, n: r.n + 1, playing: true }));
    window.clearTimeout(replayTimer.current);
    replayTimer.current = window.setTimeout(() => setReplay(r => ({ ...r, playing: false })), settings.reducedMotion ? 600 : 3000);
  };
  const hasSelection = Boolean(taskId || countrySel || connectionId);
  const autoRotate = settings.rotate && !resting && !hasSelection && view !== "withdrawal" && view !== "earnings";
  const interact = useCallback(() => { setResting(true); window.clearTimeout(restTimer.current); restTimer.current = window.setTimeout(() => setResting(false), 8000); }, []);
  const sendInterest = async (task: GlobeTask) => {
    const { error: failed } = await supabase.rpc("start_task_negotiation", { _task_id: task.id });
    if (failed) { void queryClient.invalidateQueries({ queryKey: ["connecting-overview"] }); return failed.message; }
    toast({ title: "Connection requested successfully.", description: "You can now see this task in My Tasks." });
    clearIntent(); setIntentTask(null);
    await queryClient.invalidateQueries({ queryKey: ["connecting-overview"] });
    void queryClient.invalidateQueries({ queryKey: ["open-task-board"] });
    return null;
  };
  const toggleFullscreen = () => { if (document.fullscreenElement) void document.exitFullscreen(); else void stage.current?.requestFullscreen?.().catch(() => undefined); };
  const onKey = (e: React.KeyboardEvent) => {
    if (e.target !== e.currentTarget) return;
    const act: Record<string, () => void> = { ArrowLeft: () => api.current?.nudge(-18, 0), ArrowRight: () => api.current?.nudge(18, 0), ArrowUp: () => api.current?.nudge(0, 12), ArrowDown: () => api.current?.nudge(0, -12), "+": () => api.current?.zoom(0.8), "=": () => api.current?.zoom(0.8), "-": () => api.current?.zoom(1.25), "0": () => api.current?.reset(), Escape: () => select(null) };
    if (act[e.key]) { e.preventDefault(); interact(); act[e.key](); }
  };

  const countryTasks = (code: string) => tasks.filter(t => countryCode(t.country) === code);
  const noCountry = tasks.filter(t => !countryCode(t.country)).length;
  const taskCountries = useMemo(() => [...new Set(allTasks.map(t => countryCode(t.country)).filter((c): c is string => Boolean(c)))].sort((a, b) => countryName(a).localeCompare(countryName(b))), [allTasks]);
  const goView = (v: ConnectingView) => { setNonce(n => n + 1); patch({ view: v === "explore" ? null : v, task: null, country: null, connection: null, transaction: null, live: null, list: null, public: null, published: null }); };
  const payoutReady = workerPayoutVerified(profile) || Boolean(teamRole);

  let panel: ReactNode = null;
  if (maintenance) panel = <Panel title="Connecting is being updated"><p className="text-muted-foreground">The globe is paused for maintenance. Your tasks, wallet and messages work as usual.</p><Button asChild size="sm"><Link to="/dashboard">Go to My Tasks</Link></Button></Panel>;
  else if (view === "withdrawal") panel = minimised ? null : <WithdrawalCard row={withdrawal.data} loading={Boolean(transaction) && withdrawal.isLoading} country={myCountry} onMinimise={() => setMinimised(true)} />;
  else if (view === "earnings") panel = minimised ? null : <EarningCard earning={earning.data} loading={Boolean(transaction) && earning.isLoading} onExplore={() => goView("explore")} onClose={() => setMinimised(true)} />;
  else if (publicId && !isWorker) panel = <Panel title="Switch to your Professional role" onClose={() => patch({ public: null })}><p className="text-muted-foreground">Expressing interest in a project is done from a Professional account.</p></Panel>;
  else if (publicId && resolvedDone && !resolvedTask) panel = <Panel title="This project is no longer available" onClose={() => patch({ public: null })}><p className="text-muted-foreground">It may have been assigned, cancelled or removed since you chose it.</p><Button size="sm" onClick={() => patch({ public: null, list: "1" })}>See other open projects</Button></Panel>;
  else if (selectedTask) panel = <TaskCard key={selectedTask.id} task={selectedTask} payoutReady={payoutReady} viewOnly={viewOnly} onInterest={sendInterest} onClose={() => select(null)} />;
  else if (myTask) panel = <MyTaskCard task={myTask} live={live} interests={connections.filter(c => c.kind === "interest" && c.task_id === myTask.id)} selectedConnection={connectionId} onSelectConnection={id => patch({ connection: id })} onClose={() => select(null)} />;
  else if (selectedConnection) panel = <ConnectionCard c={selectedConnection} historical={!isOpenState(selectedConnection.state)} onReplay={!isOpenState(selectedConnection.state) ? startReplay : undefined} canReplay={canReplay} replaying={replay.playing && replay.id === selectedConnection.id} onClose={() => select(null)} />;
  else if (taskId && data) panel = <Panel title="Task not available" onClose={() => select(null)}><p className="text-muted-foreground">This task is no longer open, or it is not available to your account.</p></Panel>;
  else if (countrySel) panel = <CountryCard code={countrySel} stat={data?.countries.find(c => c.code === countrySel)} tasks={countryTasks(countrySel)} connections={connections.filter(c => isOpenState(c.state) && countryCode(c.other_country) === countrySel).length} isWorker={isWorker} onTask={id => select({ type: "task", id })} onExplore={() => { setFilters({ ...filters, country: countrySel }); patch({ list: "1", country: null }); }} onConnections={() => goView("my-connections")} onReset={() => { select(null); api.current?.reset(); }} onClose={() => select(null)} />;
  else if (view === "my-connections") panel = <ConnectionsList connections={connections} onSelect={id => select({ type: "connection", id })} onExplore={() => goView("explore")} />;
  else if (view === "history") panel = <HistoryList connections={connections} onSelect={id => select({ type: "connection", id })} />;
  else if (!isWorker && (listOpen || !webgl)) panel = <Panel title="Your projects" onClose={webgl ? () => patch({ list: null }) : undefined}>
    {myTasks.map(t => <Button key={t.id} variant="outline" className="h-auto w-full justify-between gap-2 whitespace-normal text-left" onClick={() => select({ type: "task", id: t.id })}>
      <span className="min-w-0 break-words">{t.title}</span>{priceText(t)}
    </Button>)}
    {!myTasks.length && <p>No open projects.</p>}
  </Panel>;
  else if (isWorker && (listOpen || !webgl)) panel = <TaskList tasks={tasks} total={allTasks.length} onTask={id => select({ type: "task", id })} onClose={webgl ? () => patch({ list: null }) : undefined} />;

  const tab = view === "earnings" || view === "withdrawal" ? null : view;
  return (
    <section ref={stage} className="connect-stage surface-dark relative h-[calc(100dvh-3.5rem)] overflow-hidden text-foreground lg:h-dvh">
      <CosmicBackground effects={effectsAllowed && settings.effects} motion={!settings.reducedMotion} dimmed={view === "withdrawal"} />
      {!maintenance && (webgl
        ? <div tabIndex={0} role="application" data-panel-open={panel ? "" : undefined} aria-label="Interactive globe. Use the arrow keys to rotate, plus and minus to zoom, zero to reset and Escape to close a selection. Every task is also in the list view." onKeyDown={onKey} className={cn("absolute inset-y-0 left-0 right-0 focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary/60", panel && "md:right-[20rem]")}>
            <GlobeBoundary onFail={() => setWebgl(false)}><Suspense fallback={<p className="absolute inset-0 flex items-center justify-center text-sm text-muted-foreground">Loading the globe…</p>}>
              <GlobeScene markers={scene.markers} arcs={scene.arcs} ripples={scene.ripples} hub={scene.hub} focus={focus} selectedCountry={countrySel ?? (selectedTask ? countryCode(selectedTask.country) : null)} autoRotate={autoRotate} motion={!settings.reducedMotion} quality={settings.quality} apiRef={api} onPick={select} onHover={setHover} onInteract={interact} />
            </Suspense></GlobeBoundary>
          </div>
        : <p className="absolute inset-x-4 top-28 mx-auto max-w-md text-center text-sm text-muted-foreground">The 3D globe is not available on this device, so Connecting is showing lists instead. Everything else works as usual.</p>)}

      <header className="pointer-events-none absolute inset-x-0 top-0 z-20 grid grid-cols-[1fr_auto] items-start gap-x-3 gap-y-2 p-4 lg:grid-cols-[1fr_auto_1fr] lg:px-8 lg:pt-5">
        <div className="hidden min-w-0 min-[480px]:block"><h1 className="text-2xl lg:text-[1.75rem]">Connecting</h1><p className="mt-1 hidden text-xs text-muted-foreground sm:block">Discover opportunities. Connect globally. Work together.</p></div>
        <div role="tablist" aria-label="Connecting views" className="pointer-events-auto order-3 col-span-2 flex justify-center gap-1 lg:order-none lg:col-span-1">
          {TABS.map(t => <button key={t.id} type="button" role="tab" aria-selected={tab === t.id} onClick={() => goView(t.id)} className={cn("border-b-2 px-3 py-2 text-sm font-medium transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary sm:px-5 sm:text-base", tab === t.id ? "border-primary text-primary" : "border-transparent text-foreground/80 hover:text-foreground")}>{t.label}</button>)}
        </div>
        <div className="pointer-events-auto flex justify-end gap-2 max-[480px]:col-span-2 max-[480px]:justify-center">
          {!maintenance && view !== "withdrawal" && view !== "earnings" && <button type="button" className="connect-icon-btn relative" aria-label={linesFiltered ? "Connection line filters (active)" : "Connection line filters"} title="Connection line filters" aria-expanded={openPanel === "lines"} onClick={() => setOpenPanel(p => p === "lines" ? null : "lines")}><GitBranch className="h-4 w-4" />{linesFiltered && <span aria-hidden="true" className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-primary" />}</button>}
          {isWorker && !maintenance && <>
            <button type="button" className="connect-icon-btn hidden sm:inline-flex" aria-label="Search tasks" aria-expanded={openPanel === "filters"} onClick={() => setOpenPanel(p => (p === "filters" ? null : "filters"))}><Search className="h-4 w-4" /></button>
            <button type="button" className="connect-icon-btn relative" aria-label={filtersActive(filters) ? "Filters (active)" : "Filters"} aria-expanded={openPanel === "filters"} onClick={() => setOpenPanel(p => (p === "filters" ? null : "filters"))}><Filter className="h-4 w-4" />{filtersActive(filters) && <span aria-hidden="true" className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-primary" />}</button>
          </>}
          {!maintenance && (view === "explore" || isWorker) && <button type="button" className="connect-icon-btn" aria-label="List view" aria-pressed={listOpen} onClick={() => {
            setNonce(n => n + 1);
            patch({ task: null, country: null, connection: null, live: null, list: listOpen ? null : "1", view: null });
          }}><List className="h-4 w-4" /></button>}
          <button type="button" className="connect-icon-btn" aria-label="Globe settings" aria-expanded={openPanel === "settings"} onClick={() => setOpenPanel(p => (p === "settings" ? null : "settings"))}><Settings2 className="h-4 w-4" /></button>
          <button type="button" className="connect-icon-btn hidden sm:inline-flex" aria-label={fullscreen ? "Leave fullscreen" : "Fullscreen"} onClick={toggleFullscreen}>{fullscreen ? <Minimize className="h-4 w-4" /> : <Maximize className="h-4 w-4" />}</button>
        </div>
      </header>
      {openPanel === "filters" && <FiltersPanel filters={filters} countries={taskCountries} hasCountry={Boolean(myCountry)} onChange={setFilters} onClose={() => setOpenPanel(null)} />}
      {openPanel === "settings" && <SettingsPanel settings={settings} effectsAllowed={effectsAllowed} onChange={setSettings} onClose={() => setOpenPanel(null)} />}
      {openPanel === "lines" && <ConnectionLinesPanel filters={lineFilters} onChange={setLineFilters} onClose={() => setOpenPanel(null)} />}

      <div className="pointer-events-none absolute inset-x-0 top-[6.5rem] z-10 flex flex-col items-center gap-2 px-4 lg:top-20" aria-live="polite">
        {!isWorker && !maintenance && view === "explore" && !taskId && !connectionId &&
          <Button asChild size="sm" className="pointer-events-auto"><Link to="/dashboard?new=1">Post a project</Link></Button>}
        {hover && <span className="connect-chip">{countryName(hover)}</span>}
        {published && !publishedTask && <p className="connect-glass pointer-events-auto max-w-md px-4 py-3 text-center text-sm">{slowPayment ? "Your payment is not confirmed yet. Your task appears in My Tasks as soon as it is." : "Thanks — confirming your payment. Your task goes live as soon as it is confirmed."} <Link to="/dashboard" className="font-medium text-primary underline-offset-4 hover:underline">Return to My Tasks</Link></p>}
        {isWorker && intentTask && !publicId && !taskId && <p className="connect-glass pointer-events-auto flex items-center gap-3 px-4 py-2 text-sm"><button type="button" className="font-medium text-primary underline-offset-4 hover:underline" onClick={() => patch({ public: intentTask })}>Continue with the project you chose</button><button type="button" className="text-muted-foreground hover:text-foreground" onClick={() => { clearIntent(); setIntentTask(null); }}>Dismiss</button></p>}
        {error && <p role="alert" className="connect-glass px-4 py-3 text-sm text-destructive">Connecting could not be loaded. Please refresh.</p>}
        {isLoading && !maintenance && <p className="text-sm text-muted-foreground">Loading marketplace activity…</p>}
      </div>
      {panel}
      {minimised && (view === "withdrawal" || view === "earnings") && <button type="button" onClick={() => setMinimised(false)} className="connect-glass absolute right-4 top-20 z-20 px-3 py-2 text-sm font-medium text-primary">{view === "withdrawal" ? "Show withdrawal" : "Show earnings"}</button>}

      {!maintenance && data && view === "explore" && !panel && <p className="pointer-events-none absolute inset-x-0 bottom-16 z-10 px-4 text-center text-xs text-muted-foreground md:bottom-5">
        {isWorker ? (allTasks.length ? `${tasks.length} open ${tasks.length === 1 ? "task" : "tasks"}${noCountry ? ` · ${noCountry} without a country ${noCountry === 1 ? "is" : "are"} in the list view` : ""}` : "No open opportunities right now. Check back soon to discover new projects.")
          : myTasks.length ? `${myTasks.length} live ${myTasks.length === 1 ? "task" : "tasks"}` : "Explore the globe to establish your first connection."}
        {!myCountry && " · Your country is missing, so your own marker is hidden."}
      </p>}
      {!maintenance && <Legend />}
      {!maintenance && webgl && <div className={cn("absolute bottom-4 right-4 z-20 flex flex-col gap-2", panel && "max-md:hidden")}>
        <button type="button" className="connect-icon-btn" aria-label="Zoom in" onClick={() => { interact(); api.current?.zoom(0.8); }}><Plus className="h-4 w-4" /></button>
        <button type="button" className="connect-icon-btn" aria-label="Zoom out" onClick={() => { interact(); api.current?.zoom(1.25); }}><Minus className="h-4 w-4" /></button>
        <button type="button" className="connect-icon-btn" aria-label="Reset view" onClick={() => { select(null); api.current?.reset(); }}><RefreshCw className="h-4 w-4" /></button>
        {myCountry && <button type="button" className="connect-icon-btn" aria-label="Focus my country" onClick={() => { const c = COUNTRIES[myCountry]; setManual({ lat: c[0], lng: c[1], key: `me:${Date.now()}` }); }}><LocateFixed className="h-4 w-4" /></button>}
        <button type="button" className="connect-icon-btn" aria-label={settings.rotate ? "Pause rotation" : "Resume rotation"} aria-pressed={!settings.rotate} onClick={() => setSettings(s => ({ ...s, rotate: !s.rotate }))}>{settings.rotate ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}</button>
      </div>}
    </section>
  );
}
