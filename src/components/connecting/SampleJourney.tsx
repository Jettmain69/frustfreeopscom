import { useCallback, useEffect, useMemo, useState } from "react";
import { Pause, Play, RotateCcw, SkipForward, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DEMO_LABEL, DEMO_SECONDS, DEMO_STEPS, demoScene, demoStepAt } from "@/lib/connecting/public";
import { track } from "@/lib/funnel";
import { cn } from "@/lib/utils";

/**
 * The guided sample project. It is a timer over fixed illustrative data: it reads and writes nothing in the
 * marketplace, so it can never create an account, a task, an interest, a notification or a payment.
 */
export function useSampleJourney(reducedMotion: boolean) {
  const [state, setState] = useState({ on: false, sec: 0, playing: false });
  useEffect(() => {
    if (!state.on || !state.playing) return;
    const id = window.setInterval(() => setState(s => { const sec = Math.min(DEMO_SECONDS, s.sec + 0.25); return { ...s, sec, playing: sec < DEMO_SECONDS }; }), 250);
    return () => window.clearInterval(id);
  }, [state.on, state.playing]);
  const finished = state.on && state.sec >= DEMO_SECONDS;
  useEffect(() => { if (finished) track("sample_journey_completed"); }, [finished]);
  const step = demoStepAt(state.sec);
  // One picture per step, so the globe is not rebuilt four times a second.
  const scene = useMemo(() => (state.on ? demoScene(DEMO_STEPS[step].from) : null), [state.on, step]);
  // With reduced motion the visitor moves through the steps by hand; nothing advances on its own.
  const start = useCallback(() => { track("sample_journey_started"); setState({ on: true, sec: 0, playing: !reducedMotion }); }, [reducedMotion]);
  return {
    ...state, step, finished, scene, start,
    pause: () => setState(s => ({ ...s, playing: false })),
    resume: () => setState(s => ({ ...s, playing: s.sec < DEMO_SECONDS })),
    next: () => setState(s => ({ ...s, sec: s.sec >= DEMO_STEPS[DEMO_STEPS.length - 1].from ? DEMO_SECONDS : DEMO_STEPS[demoStepAt(s.sec) + 1].from })),
    skip: () => setState(s => ({ ...s, sec: DEMO_SECONDS, playing: false })),
    close: () => setState({ on: false, sec: 0, playing: false }),
  };
}
export type SampleJourneyState = ReturnType<typeof useSampleJourney>;

export function SampleJourneyCard({ journey, reducedMotion, onHire, onWork, className }: { journey: SampleJourneyState; reducedMotion: boolean; onHire: () => void; onWork: () => void; className?: string }) {
  if (!journey.on) return null;
  const last = journey.step === DEMO_STEPS.length - 1;
  return (
    <section aria-label={DEMO_LABEL} className={cn("connect-glass z-30 w-[min(26rem,calc(100%-1rem))] p-4 text-sm animate-in fade-in-0 slide-in-from-bottom-2", className)}>
      <div className="flex items-start justify-between gap-3">
        <div><p className="connect-chip inline-block">{DEMO_LABEL}</p><p className="mt-1 text-xs text-muted-foreground">Illustrative example. This is not live marketplace activity.</p></div>
        <button type="button" onClick={journey.close} aria-label="Close sample project" className="rounded-md p-1 text-muted-foreground hover:text-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"><X className="h-4 w-4" /></button>
      </div>
      <p aria-live="polite" className={cn("mt-3 min-h-[2.75rem] font-medium leading-snug", last && "text-lg text-primary")}>{DEMO_STEPS[journey.step].caption}</p>
      <ol aria-label={`Step ${journey.step + 1} of ${DEMO_STEPS.length}`} className="mt-3 grid grid-cols-7 gap-1">{DEMO_STEPS.map((s, i) => <li key={s.from} className={cn("h-1 rounded-full", i <= journey.step ? "bg-primary" : "bg-white/15")} />)}</ol>
      {last && <div className="mt-4 flex flex-wrap gap-2"><Button size="sm" onClick={onHire}>{journey.finished ? "Start Your Own Project" : "I Want to Hire"}</Button><Button size="sm" variant="outline" onClick={onWork}>{journey.finished ? "Find Similar Work" : "I Want to Work"}</Button></div>}
      <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-white/10 pt-3">
        {reducedMotion ? !journey.finished && <Button size="sm" variant="outline" onClick={journey.next}>Next step</Button>
          : !journey.finished && (journey.playing ? <Button size="sm" variant="ghost" onClick={journey.pause}><Pause aria-hidden="true" />Pause</Button> : <Button size="sm" variant="ghost" onClick={journey.resume}><Play aria-hidden="true" />Play</Button>)}
        <Button size="sm" variant="ghost" onClick={journey.start}><RotateCcw aria-hidden="true" />Replay</Button>
        {!journey.finished && <Button size="sm" variant="ghost" onClick={journey.skip}><SkipForward aria-hidden="true" />Skip</Button>}
        <Button size="sm" variant="ghost" onClick={journey.close}>Close</Button>
      </div>
    </section>
  );
}
