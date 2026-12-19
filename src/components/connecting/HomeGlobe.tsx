import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Play } from "lucide-react";
import { COUNTRIES, MARKER_COLORS, countryCode, countryName } from "@/lib/connecting/geo";
import { DEMO_BUDGET, DEMO_LABEL } from "@/lib/connecting/public";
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
  return (
    <div className="absolute inset-0">
      <PublicStage markers={scene?.markers ?? markers} arcs={scene?.arcs ?? []} ripples={scene?.ripples ?? []} focus={scene?.focus ?? { lat: 22, lng: 20, key: "home" }} selectedCountry={null}
        autoRotate={!journey.on} motion={!reduced} passive apiRef={api} onPick={pick} onHover={setHover} />
      {hover && !journey.on && <span className="connect-chip pointer-events-none absolute left-1/2 top-3 z-20 -translate-x-1/2">{countryName(hover)}</span>}
      {journey.on
        ? <SampleJourneyCard journey={journey} reducedMotion={reduced} className="absolute bottom-3 left-2 sm:left-3" onHire={() => register({ role: "client" }, "post_task_cta_clicked")} onWork={() => register({ role: "worker" }, "find_work_cta_clicked")} />
        : <button type="button" onClick={journey.start} className="connect-glass absolute bottom-3 left-2 z-20 flex max-w-[calc(100%-4.5rem)] items-center gap-3 p-3 text-left text-sm transition-colors hover:border-primary/60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary sm:left-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground"><Play className="h-4 w-4" aria-hidden="true" /></span>
            <span className="min-w-0"><span className="block text-xs font-semibold text-primary">{DEMO_LABEL}</span><span className="block truncate text-foreground/90">Website development · ${DEMO_BUDGET} · United States</span></span>
          </button>}
    </div>
  );
}
