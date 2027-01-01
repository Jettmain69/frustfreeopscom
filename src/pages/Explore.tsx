import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { Link, Navigate, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { ArrowRight, CalendarDays, CheckCircle2, FileText, MapPin, Play } from "lucide-react";
import { Header } from "@/components/landing/Header";
import { Footer } from "@/components/landing/Footer";
import { SEO } from "@/components/SEO";
import { Button } from "@/components/ui/button";
import { CosmicBackground } from "@/components/connecting/CosmicBackground";
import { PublicStage, type StageFocus } from "@/components/connecting/PublicStage";
import { SampleJourneyCard, useSampleJourney } from "@/components/connecting/SampleJourney";
import { Panel } from "@/components/connecting/panels";
import { ShareRow } from "@/components/connecting/ShareRow";
import type { GlobeApi, GlobeArc, GlobeMarker, GlobeRipple, GlobeSelection } from "@/components/connecting/GlobeScene";
import { usePublicExplore, usePublicJourney } from "@/hooks/use-public-explore";
import { useRegisterIntent } from "@/hooks/use-register-intent";
import { COUNTRIES, MARKER_COLORS, STATE_META, countryCode, countryName, isUuid, latLngToVec, markerLatLng, vecToLatLng, type Vec3 } from "@/lib/connecting/geo";
import type { PublicTask } from "@/lib/connecting/public";
import { journeyPath, publicCategory, publicTaskPath, saveDraft } from "@/lib/intent";
import { captureAttribution, track } from "@/lib/funnel";
import { money } from "@/lib/currency";

const CLUSTER_FROM = 7;
const dateOnly = (v: string) => new Intl.DateTimeFormat(undefined, { dateStyle: "medium" }).format(new Date(v));
const budgetText = (t: PublicTask) => `${money(t.budget)}${t.pricing_type === "hourly" ? " per hour" : ""}`;
const place = (code: string | null) => (code ? countryName(code) : "Location unavailable");
const itemClass = "w-full rounded-lg border border-white/10 bg-white/[0.03] p-3 text-left transition-colors hover:border-primary/50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary";

/** The public Connecting page. It reads only public_explore() and public_journey(): no member data, and nothing is written. */
export default function Explore() {
  const { publicId, shareId } = useParams();
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate(), register = useRegisterIntent();
  const { data, isLoading, error } = usePublicExplore();
  const share = isUuid(shareId) ? shareId : null, journeyQuery = usePublicJourney(share);
  const reduced = useMemo(() => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false, []);
  const demo = useSampleJourney(reduced), api = useRef<GlobeApi | null>(null);
  const [hover, setHover] = useState<string | null>(null), [nonce, setNonce] = useState(0);

  const country = countryCode(params.get("country")), category = publicCategory(params.get("category")), hiring = params.get("hire") === "1";
  const patch = useCallback((changes: Record<string, string | null>) => setParams(prev => { const next = new URLSearchParams(prev); for (const [k, v] of Object.entries(changes)) { if (v) next.set(k, v); else next.delete(k); } return next; }, { replace: true }), [setParams]);
  const all = useMemo(() => data?.tasks ?? [], [data]);
  const tasks = useMemo(() => (category ? all.filter(t => t.category === category) : all), [all, category]);
  const task = publicId ? all.find(t => t.id === publicId) : undefined;
  const categories = useMemo(() => [...new Set(all.map(t => t.category))].sort(), [all]);
  const keep = params.toString() ? `?${params}` : "";

  useEffect(() => { captureAttribution(window.location.search); }, []);
  const startDemo = demo.start;
  useEffect(() => { if (params.get("demo") === "1") { startDemo(); patch({ demo: null }); } }, [params, patch, startDemo]);
  useEffect(() => { if (task) track("task_preview_opened"); }, [task]);
  // A project opened from the list further down the page is shown on the globe at the top.
  useEffect(() => { if (publicId || share) window.scrollTo({ top: 0 }); }, [publicId, share]);
  useEffect(() => { if (country) track("country_selected"); }, [country]);

  const select = (s: GlobeSelection | null) => {
    if (demo.on) return;
    setNonce(n => n + 1);
    if (!s) { if (publicId || share) navigate(`/explore${keep}`); else patch({ country: null, hire: null }); }
    else if (s.type === "task") navigate(`${publicTaskPath(s.id)}${keep}`);
    else if (s.type === "country") { if (publicId || share) navigate(`/explore?country=${s.id}${category ? `&category=${encodeURIComponent(category)}` : ""}`); else patch({ country: s.id, hire: null }); }
  };

  const journey = journeyQuery.data;
  const scene = useMemo(() => {
    const markers: GlobeMarker[] = [], arcs: GlobeArc[] = [], ripples: GlobeRipple[] = [];
    const vec = (p: [number, number]): Vec3 => latLngToVec(p[0], p[1], 1.012);
    if (share) {
      const w = markerLatLng(countryCode(journey?.worker_country), `w:${share}`), c = markerLatLng(countryCode(journey?.client_country), `c:${share}`);
      if (w && c) { arcs.push({ id: "shared", from: vec(w), to: vec(c), color: STATE_META.completed.color, style: STATE_META.completed.style, selected: true, replay: 1 }); ripples.push({ id: "sw", lat: w[0], lng: w[1], color: MARKER_COLORS.hub }, { id: "sc", lat: c[0], lng: c[1], color: MARKER_COLORS.hub }); }
      return { markers, arcs, ripples };
    }
    const groups = new Map<string, PublicTask[]>();
    for (const t of tasks) { const code = countryCode(t.country); if (code) groups.set(code, [...(groups.get(code) ?? []), t]); }
    for (const [code, list] of groups) {
      if (list.length >= CLUSTER_FROM && country !== code && !list.some(t => t.id === publicId)) { const c = COUNTRIES[code]; markers.push({ id: `k:${code}`, kind: "task", lat: c[0], lng: c[1], color: MARKER_COLORS.task, label: `${list.length} projects`, select: { type: "country", id: code } }); continue; }
      for (const t of list) { const p = markerLatLng(code, t.id)!; markers.push({ id: t.id, kind: "task", lat: p[0], lng: p[1], color: MARKER_COLORS.task, dim: Boolean(publicId && publicId !== t.id), label: t.id === publicId ? t.title.slice(0, 28) : undefined, select: { type: "task", id: t.id } }); if (t.id === publicId) ripples.push({ id: t.id, lat: p[0], lng: p[1], color: MARKER_COLORS.task }); }
    }
    return { markers, arcs, ripples };
  }, [share, journey, tasks, country, publicId]);

  const focus: StageFocus = useMemo(() => {
    if (share && journey) {
      const w = markerLatLng(countryCode(journey.worker_country), `w:${share}`), c = markerLatLng(countryCode(journey.client_country), `c:${share}`);
      if (w && c) { const a = latLngToVec(w[0], w[1]), b = latLngToVec(c[0], c[1]), mid: Vec3 = [a[0] + b[0], a[1] + b[1], a[2] + b[2]]; if (Math.hypot(...mid) > 0.2) { const m = vecToLatLng(mid); return { lat: m[0], lng: m[1], key: `j:${share}` }; } }
      const one = w ?? c; if (one) return { lat: one[0], lng: one[1], key: `j:${share}` };
    }
    if (task) { const p = markerLatLng(countryCode(task.country), task.id); if (p) return { lat: p[0], lng: p[1], close: true, key: `t:${task.id}:${nonce}` }; }
    if (country) return { lat: COUNTRIES[country][0], lng: COUNTRIES[country][1], close: true, key: `k:${country}:${nonce}` };
    return { lat: 22, lng: 20, key: "home" };
  }, [share, journey, task, country, nonce]);

  if (data && !data.enabled) return <Navigate to="/" replace />;
  const active = demo.scene;
  const interested = (t: PublicTask) => register({ role: "worker", task: t.id, country: countryCode(t.country) ?? undefined, category: category || undefined }, "interest_cta_clicked");
  const alternatives = (like?: string) => { const same = like ? all.filter(t => t.category === like && t.id !== publicId) : []; return (same.length ? same : all.filter(t => t.id !== publicId)).slice(0, 6); };

  let panel = null;
  if (demo.on) panel = null;
  else if (share) panel = journeyQuery.isLoading ? <Panel title="Shared journey"><p className="text-muted-foreground">Loading…</p></Panel>
    : !journey ? <Panel title="This journey is no longer shared" onClose={() => select(null)}><p className="text-muted-foreground">The member who shared it has removed the link.</p><Button size="sm" onClick={() => navigate("/explore")}>Explore open projects</Button></Panel>
    : <Panel title="A completed project on FrustFreeOps" eyebrow="Shared journey" onClose={() => select(null)}>
        <p className="flex items-center gap-2 font-medium text-primary"><CheckCircle2 className="h-4 w-4" aria-hidden="true" />Project completed</p>
        <p className="flex items-start gap-2 text-muted-foreground"><FileText className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />{journey.category}</p>
        <p className="flex items-start gap-2 text-muted-foreground"><MapPin className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" /><span className="inline-flex flex-wrap items-center gap-1">{place(countryCode(journey.worker_country))}<ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />{place(countryCode(journey.client_country))}</span></p>
        <p className="text-xs text-muted-foreground">Shared by one of the two members. Names, amounts and project details stay private; points on the globe are illustrative.</p>
        <div className="space-y-2 border-t border-white/10 pt-4"><p className="font-medium">Ready to make your first connection?</p><div className="flex flex-wrap gap-2"><Button size="sm" onClick={() => register({ role: "client" }, "post_task_cta_clicked")}>Post a Task</Button><Button size="sm" variant="outline" onClick={() => register({ role: "worker" }, "find_work_cta_clicked")}>Find Work</Button></div></div>
      </Panel>;
  else if (task) panel = <Panel title={task.title} eyebrow={task.category} onClose={() => select(null)}>
      <p className="text-2xl font-semibold text-primary">{budgetText(task)} <span className="text-xs font-medium uppercase text-muted-foreground">{task.currency}</span></p>
      <div className="space-y-2 border-b border-white/10 pb-4">
        <Button className="w-full" onClick={() => interested(task)}><CheckCircle2 aria-hidden="true" />I'm Interested</Button>
        <p className="text-center text-xs text-muted-foreground">Create a free account to connect with this client.</p>
      </div>
      <div className="space-y-2 text-muted-foreground">
        <p className="flex items-start gap-2"><MapPin className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />{place(countryCode(task.country))}</p>
        <p className="flex items-start gap-2"><FileText className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />{task.pricing_type === "hourly" ? "Hourly project" : "Fixed-price project"}</p>
        <p className="flex items-start gap-2"><CalendarDays className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />{task.deadline ? `Due ${dateOnly(task.deadline)}` : "No deadline"}</p>
      </div>
      <p className="break-words leading-6 text-foreground/85">{task.preview}</p>
      <p className="text-xs text-muted-foreground">This is a short public preview. The full brief and the client's profile are shown after you sign in.</p>
      <Button size="sm" variant="outline" onClick={() => interested(task)}>Create Free Account</Button>
      <div className="space-y-2 border-t border-white/10 pt-4"><p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Share this project</p><ShareRow path={publicTaskPath(task.id)} title={task.title} /></div>
    </Panel>;
  else if (publicId && data) { const others = alternatives(); panel = <Panel title="This project is no longer available" onClose={() => select(null)}>
      <p className="text-muted-foreground">It may have been assigned, completed or removed by the client.</p>
      {others.length > 0 ? <><p className="font-medium">Other open projects</p><ul className="space-y-2">{others.map(t => <li key={t.id}><button type="button" className={itemClass} onClick={() => select({ type: "task", id: t.id })}><p className="font-medium">{t.title}</p><p className="mt-0.5 text-xs text-muted-foreground">{t.category} · {place(countryCode(t.country))} · {budgetText(t)}</p></button></li>)}</ul></>
        : <Button size="sm" onClick={() => register({ role: "worker" }, "find_work_cta_clicked")}>Find Work</Button>}
    </Panel>; }
  else if (country) { const here = tasks.filter(t => countryCode(t.country) === country); panel = <Panel title={countryName(country)} eyebrow="Country" onClose={() => select(null)}>
      <div><p className="text-base font-semibold">Looking for talent in {countryName(country)}?</p><p className="mt-1 text-muted-foreground">Post your project and discover interested professionals.</p></div>
      {hiring ? <DraftForm onCancel={() => patch({ hire: null })} onContinue={draft => { const saved = saveDraft(draft); register({ role: "client", draft: saved, country }, "post_task_cta_clicked"); }} />
        : <div className="flex flex-wrap gap-2"><Button size="sm" onClick={() => patch({ hire: "1" })}>Hire Talent</Button><Button size="sm" variant="outline" onClick={() => register({ role: "client", country }, "post_task_cta_clicked")}>Post a Task</Button></div>}
      {!hiring && <div className="space-y-2 border-t border-white/10 pt-4">
        <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Explore Projects</p>
        {here.length ? <ul className="space-y-2">{here.slice(0, 30).map(t => <li key={t.id}><button type="button" className={itemClass} onClick={() => select({ type: "task", id: t.id })}><p className="font-medium">{t.title}</p><p className="mt-0.5 text-xs text-muted-foreground">{t.category} · {budgetText(t)}</p></button></li>)}</ul>
          : <p className="rounded-lg border border-dashed border-white/15 p-4 text-center text-muted-foreground">No public projects here right now{category ? " in this category" : ""}.</p>}
        <Button size="sm" variant="outline" onClick={() => register({ role: "worker", country, category: category || undefined }, "find_work_cta_clicked")}>Find Work</Button>
      </div>}
    </Panel>; }

  const title = task ? `${task.title} | FrustFreeOps` : share ? "A completed project on FrustFreeOps" : "Connecting | Explore projects on the FrustFreeOps globe";
  const description = task ? `${task.category} · ${place(countryCode(task.country))}. ${task.preview}`.slice(0, 155) : "Explore open projects around the world on an interactive globe, watch a sample project, and join FrustFreeOps to hire a professional or find paid work.";
  return (
    <main className="public-theme min-h-screen bg-background text-foreground">
      <SEO title={title} description={description} path={task ? publicTaskPath(task.id) : share ? journeyPath(share) : "/explore"} />
      <Header />
      <section className="connect-stage surface-dark relative mt-16 h-[calc(100dvh-4rem)] max-h-[60rem] min-h-[34rem] overflow-hidden text-foreground">
        <CosmicBackground effects motion={!reduced} />
        <PublicStage markers={active?.markers ?? scene.markers} arcs={active?.arcs ?? scene.arcs} ripples={active?.ripples ?? scene.ripples} focus={active?.focus ?? focus} selectedCountry={active ? null : country ?? (task ? countryCode(task.country) : null)}
          autoRotate={!demo.on && !panel} motion={!reduced} apiRef={api} onPick={select} onHover={setHover} controlsClassName={`absolute bottom-4 right-4 z-20 flex flex-col gap-2${panel ? " max-md:hidden" : ""}`} />
        <header className="pointer-events-none absolute inset-x-0 top-0 z-20 flex flex-wrap items-start justify-between gap-3 p-4 lg:px-8 lg:pt-5">
          <div className="min-w-0"><h1 className="text-2xl lg:text-[1.75rem]">Connecting</h1><p className="mt-1 text-xs text-muted-foreground">Discover opportunities. Connect globally. Work together.</p></div>
          <div className="pointer-events-auto flex flex-wrap items-center justify-end gap-2">
            {categories.length > 0 && <select className="connect-field w-auto" aria-label="Category" value={category} onChange={e => patch({ category: e.target.value || null })}><option value="">All categories</option>{categories.map(c => <option key={c} value={c}>{c}</option>)}</select>}
            {!demo.on && <Button size="sm" variant="outline" onClick={demo.start}><Play aria-hidden="true" />Watch a sample project</Button>}
          </div>
        </header>
        <div className="pointer-events-none absolute inset-x-0 top-24 z-10 flex flex-col items-center gap-2 px-4" aria-live="polite">
          {hover && !demo.on && <span className="connect-chip">{countryName(hover)}</span>}
          {error && <p role="alert" className="connect-glass px-4 py-3 text-sm text-destructive">Projects could not be loaded. Please refresh.</p>}
          {isLoading && <p className="text-sm text-muted-foreground">Loading open projects…</p>}
        </div>
        {panel}
        <SampleJourneyCard journey={demo} reducedMotion={reduced} className="absolute inset-x-0 bottom-4 mx-auto md:bottom-6" onHire={() => register({ role: "client" }, "post_task_cta_clicked")} onWork={() => register({ role: "worker" }, "find_work_cta_clicked")} />
        {data && !panel && !demo.on && <p className="pointer-events-none absolute inset-x-0 bottom-5 z-10 px-16 text-center text-xs text-muted-foreground">
          {all.length ? `${tasks.length} open ${tasks.length === 1 ? "project" : "projects"}${category ? ` in ${category}` : ""}. Select a marker or a country.` : "No public projects right now. Select a country to post yours, or watch the sample project."}
        </p>}
      </section>
      <section aria-labelledby="open-projects" className="container px-6 py-14">
        <h2 id="open-projects" className="text-2xl font-semibold">Open projects</h2>
        <p className="mt-2 max-w-2xl text-sm text-muted-foreground">Short public previews. Create a free account to see the full brief and tell the client you are interested.</p>
        {tasks.length ? <ul className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{tasks.slice(0, 60).map(t => <li key={t.id}><Link to={`${publicTaskPath(t.id)}${keep}`} className="block h-full rounded-lg border border-border bg-card p-5 transition-colors hover:border-primary/50">
            <p className="text-xs font-semibold uppercase text-primary">{t.category}</p><p className="mt-2 font-semibold">{t.title}</p><p className="mt-2 line-clamp-2 text-sm text-muted-foreground">{t.preview}</p>
            <p className="mt-3 text-sm"><span className="font-semibold">{budgetText(t)}</span> · {place(countryCode(t.country))}{t.deadline ? ` · Due ${dateOnly(t.deadline)}` : ""}</p></Link></li>)}</ul>
          : <div className="mt-8 rounded-lg border border-dashed border-border p-8 text-center"><p className="text-muted-foreground">{all.length ? "No projects match this category." : "New projects appear here as clients post them."}</p><div className="mt-5 flex flex-wrap justify-center gap-3"><Button onClick={() => register({ role: "client" }, "post_task_cta_clicked")}>Post a Task</Button><Button variant="outline" onClick={() => register({ role: "worker" }, "find_work_cta_clicked")}>Find Work</Button></div></div>}
      </section>
      <Footer />
    </main>
  );
}

/** A visitor's first notes for a task. Text only; it stays in this browser for 24 hours and nothing is posted or charged. */
function DraftForm({ onContinue, onCancel }: { onContinue: (d: { title: string; description: string; budget: string; deadline: string }) => void; onCancel: () => void }) {
  const [d, setD] = useState({ title: "", description: "", budget: "", deadline: "" });
  const submit = (e: FormEvent) => { e.preventDefault(); onContinue(d); };
  const today = new Date().toISOString().slice(0, 10);
  return (
    <form onSubmit={submit} className="space-y-3">
      <label className="block space-y-1"><span className="text-xs text-muted-foreground">Task title</span><input className="connect-field" maxLength={140} value={d.title} onChange={e => setD({ ...d, title: e.target.value })} /></label>
      <label className="block space-y-1"><span className="text-xs text-muted-foreground">Short description</span><textarea className="connect-field h-20 py-2" maxLength={2000} value={d.description} onChange={e => setD({ ...d, description: e.target.value })} /></label>
      <div className="grid grid-cols-2 gap-2">
        <label className="block space-y-1"><span className="text-xs text-muted-foreground">Budget (USD)</span><input className="connect-field" type="number" inputMode="decimal" min="5" step="0.01" value={d.budget} onChange={e => setD({ ...d, budget: e.target.value })} /></label>
        <label className="block space-y-1"><span className="text-xs text-muted-foreground">Deadline</span><input className="connect-field" type="date" min={today} value={d.deadline} onChange={e => setD({ ...d, deadline: e.target.value })} /></label>
      </div>
      <p className="text-xs text-muted-foreground">Your notes stay in this browser for 24 hours. Nothing is published or charged; you review and edit everything after creating your account.</p>
      <div className="flex gap-2"><Button type="submit" size="sm">Continue</Button><Button type="button" size="sm" variant="outline" onClick={onCancel}>Back</Button></div>
    </form>
  );
}
