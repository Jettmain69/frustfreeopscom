import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import { COUNTRIES, MARKER_COLORS, countryCode, countryName } from "@/lib/connecting/geo";
import { DEMO_BUDGET, DEMO_LABEL, demoScene } from "@/lib/connecting/public";
import { publicTaskPath } from "@/lib/intent";
import { usePublicExplore } from "@/hooks/use-public-explore";
import { useRegisterIntent } from "@/hooks/use-register-intent";
import { track } from "@/lib/funnel";
import { PublicStage } from "./PublicStage";
import { SampleJourneyCard, useSampleJourney } from "./SampleJourney";
import type { GlobeApi, GlobeMarker, GlobeSelection } from "./GlobeScene";

/**
 * The homepage's globe. It shows only public previews (one marker per country) and the labelled sample project;
 * a click opens the public Explore page. `demo` is a counter: each increase starts the sample project.
 */
export default function HomeGlobe({ demo }: { demo: number }) {
  const navigate = useNavigate(), register = useRegisterIntent();
  const { data } = usePublicExplore();
  const reduced = useMemo(() => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false, []);
  const journey = useSampleJourney(reduced), api = useRef<GlobeApi | null>(null);
  const [hover, setHover] = useState<string | null>(null);
  const start = journey.start;
  useEffect(() => { if (demo > 0) start(); }, [demo, start]);

  const markers = useMemo<GlobeMarker[]>(() => {
    const groups = new Map<string, string[]>();
    for (const t of data?.tasks ?? []) { const code = countryCode(t.country); if (code) groups.set(code, [...(groups.get(code) ?? []), t.id]); }
    return [...groups].map(([code, ids]) => ({ id: `k:${code}`, kind: "task" as const, lat: COUNTRIES[code][0], lng: COUNTRIES[code][1], color: MARKER_COLORS.task, label: ids.length === 1 ? "1 project" : `${ids.length} projects`, select: ids.length === 1 ? { type: "task" as const, id: ids[0] } : { type: "country" as const, id: code } }));
  }, [data]);
  const pick = (s: GlobeSelection | null) => {
    if (!s || journey.on) return;
    if (s.type === "task") { track("task_preview_opened"); navigate(publicTaskPath(s.id)); }
    else if (s.type === "country") { track("country_selected"); navigate(`/explore?country=${s.id}`); }
  };
  const scene = journey.scene;
  // At rest the globe carries the sample project's connection, named as a sample by the card beside it.
  const restingArcs = useMemo(() => demoScene(13).arcs.map(a => ({ ...a, id: `rest-${a.id}`, selected: false })), []);
  return (
    <div className="relative sm:absolute sm:inset-0">
      <div className="relative h-[23rem] sm:absolute sm:inset-0 sm:h-auto">
      <PublicStage markers={scene?.markers ?? markers} arcs={scene?.arcs ?? restingArcs} ripples={scene?.ripples ?? []} focus={scene?.focus ?? { lat: 40, lng: 40, key: "home" }} selectedCountry={null}
        autoRotate={!journey.on} motion={!reduced} passive showZoomControls={false} showResetControl={false} apiRef={api} onPick={pick} onHover={setHover} controlsClassName="absolute right-2 top-2 z-20 flex flex-col gap-2 max-sm:hidden" />
      {hover && !journey.on && <span className="connect-chip pointer-events-none absolute left-1/2 top-3 z-20 -translate-x-1/2">{countryName(hover)}</span>}
      </div>
      {journey.on
        ? <SampleJourneyCard journey={journey} reducedMotion={reduced} className="relative mx-auto mt-2 sm:absolute sm:bottom-2 sm:right-2 sm:mx-0 sm:mt-0" onHire={() => register({ role: "client" }, "post_task_cta_clicked")} onWork={() => register({ role: "worker" }, "find_work_cta_clicked")} />
        : <button type="button" onClick={journey.start} aria-label={`${DEMO_LABEL}: view journey`} className="connect-glass relative mx-auto mt-2 block z-20 w-[min(17rem,calc(100%-0.5rem))] border-primary/60 p-3 text-left transition-colors hover:border-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary sm:absolute sm:bottom-2 sm:right-2 sm:mx-0 sm:mt-0 sm:p-4">
            <span className="block text-[0.6875rem] font-semibold uppercase tracking-[0.18em] text-primary">Sample project</span>
            <span className="mt-1 block text-base font-semibold leading-snug sm:mt-1.5 sm:text-lg">Website development</span>
            <span className="mt-1 block text-sm text-muted-foreground">${DEMO_BUDGET} · United States</span>
            <span className="mt-2 flex items-center gap-1.5 border-t border-white/10 pt-2 text-sm font-semibold text-primary sm:mt-3 sm:pt-3">View journey <ArrowRight className="h-4 w-4" aria-hidden="true" /></span>
          </button>}
    </div>
  );
}
