import { Component, Suspense, lazy, useEffect, useRef, useState, type MutableRefObject, type ReactNode } from "react";
import { Minus, Plus, RefreshCw } from "lucide-react";
import { webglAvailable } from "./land";
import { track } from "@/lib/funnel";
import type { GlobeApi, GlobeArc, GlobeMarker, GlobeRipple, GlobeSelection } from "./GlobeScene";

// The 3D libraries arrive in their own download, after the page's text and buttons are already usable.
const GlobeScene = lazy(() => import("./GlobeScene"));
class Boundary extends Component<{ onFail: () => void; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch() { this.props.onFail(); }
  render() { return this.state.failed ? null : this.props.children; }
}
const Loaded = () => { useEffect(() => { track("globe_loaded"); }, []); return null; };
/** A light stand-in drawn with CSS while the globe loads, and where 3D is not available. */
export const GlobeOrb = ({ label }: { label?: string }) => <div className="absolute inset-0 flex items-center justify-center" role={label ? "status" : undefined}><div className="connect-orb" aria-hidden="true" />{label && <p className="absolute bottom-3 px-4 text-center text-xs text-muted-foreground">{label}</p>}</div>;

export type StageFocus = { lat: number; lng: number; close?: boolean; regional?: boolean; key: string } | null;
type Props = {
  markers: GlobeMarker[]; arcs: GlobeArc[]; ripples: GlobeRipple[]; focus: StageFocus; selectedCountry: string | null;
  autoRotate: boolean; motion: boolean; passive?: boolean; apiRef: MutableRefObject<GlobeApi | null>;
  onPick: (s: GlobeSelection | null) => void; onHover: (code: string | null) => void; onAvailability?: (webgl: boolean) => void;
  controlsClassName?: string; showZoomControls?: boolean; showResetControl?: boolean;
};

/** The shared golden globe for public pages: same scene as the member's Connecting, fed only with public or sample data. */
export function PublicStage({ markers, arcs, ripples, focus, selectedCountry, autoRotate, motion, passive, apiRef, onPick, onHover, onAvailability, controlsClassName, showZoomControls = true, showResetControl = true }: Props) {
  const [webgl, setWebgl] = useState(webglAvailable), [resting, setResting] = useState(false), [visible, setVisible] = useState(true), [tabHidden, setTabHidden] = useState(() => document.hidden);
  const box = useRef<HTMLDivElement>(null), timer = useRef<number>();
  useEffect(() => { onAvailability?.(webgl); }, [webgl, onAvailability]);
  // Nothing is drawn while the globe is scrolled out of view or the tab is in the background.
  useEffect(() => {
    const el = box.current; if (!el) return;
    const io = new IntersectionObserver(([e]) => setVisible(e.isIntersecting), { rootMargin: "120px" });
    io.observe(el);
    const onTab = () => setTabHidden(document.hidden);
    document.addEventListener("visibilitychange", onTab);
    return () => { io.disconnect(); document.removeEventListener("visibilitychange", onTab); window.clearTimeout(timer.current); };
  }, []);
  const interact = () => { track("globe_interaction"); setResting(true); window.clearTimeout(timer.current); timer.current = window.setTimeout(() => setResting(false), 8000); };
  const small = typeof window !== "undefined" && window.innerWidth < 768;
  return (
    <div ref={box} className="absolute inset-0">
      {webgl ? <Boundary onFail={() => setWebgl(false)}><Suspense fallback={<GlobeOrb label="Loading the globe…" />}>
        <GlobeScene markers={markers} arcs={arcs} ripples={ripples} hub={null} focus={focus} selectedCountry={selectedCountry} autoRotate={autoRotate && !resting} motion={motion} quality={small ? "standard" : "high"}
          passive={passive} paused={!visible || tabHidden} apiRef={apiRef} onPick={onPick} onHover={onHover} onInteract={interact} />
        <Loaded />
      </Suspense></Boundary> : <GlobeOrb label="The 3D globe is not available on this device. Everything is also listed below." />}
      {webgl && (showZoomControls || showResetControl) && <div className={controlsClassName ?? "absolute bottom-3 right-3 z-20 flex flex-col gap-2"}>
        {showZoomControls && <><button type="button" className="connect-icon-btn" aria-label="Zoom in" onClick={() => { interact(); apiRef.current?.zoom(0.8); }}><Plus className="h-4 w-4" /></button>
        <button type="button" className="connect-icon-btn" aria-label="Zoom out" onClick={() => { interact(); apiRef.current?.zoom(1.25); }}><Minus className="h-4 w-4" /></button></>}
        {showResetControl && <button type="button" className="connect-icon-btn" aria-label="Reset view" onClick={() => { onPick(null); apiRef.current?.reset(); }}><RefreshCw className="h-4 w-4" /></button>}
      </div>}
    </div>
  );
}
