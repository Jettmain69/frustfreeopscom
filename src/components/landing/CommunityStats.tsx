import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, Medal } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/contexts/auth-context";
import { useCommunityStats, useFoundingStatus } from "@/hooks/use-community-stats";
import { campaignView, counterLink, foundingCta, formatCount, sectionCopy, type FoundingRole } from "@/lib/founding";

const INTRO_MS = 1200, CHANGE_MS = 600;

/** Counts up once when first shown, then moves only when its own value changes, with a short gold pulse. */
function Counter({ value, start }: { value: number; start: boolean }) {
  const [shown, setShown] = useState(0);
  const [pulse, setPulse] = useState(0);
  const at = useRef(0), intro = useRef(true);
  useEffect(() => {
    if (!start) return;
    const from = at.current, first = intro.current;
    intro.current = false;
    if (from === value) return;
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) { at.current = value; setShown(value); return; }
    if (!first) setPulse(n => n + 1);
    const began = performance.now(), length = first ? INTRO_MS : CHANGE_MS;
    let frame = 0;
    const step = (now: number) => {
      const k = Math.min(1, (now - began) / length), v = Math.round(from + (value - from) * (1 - Math.pow(1 - k, 3)));
      at.current = v; setShown(v);
      if (k < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [value, start]);
  return <span key={pulse} aria-hidden="true" className={`block whitespace-nowrap text-4xl font-bold leading-none tabular-nums text-primary sm:text-5xl ${pulse ? "stat-pulse" : ""}`}>{formatCount(shown)}</span>;
}

/**
 * Homepage community totals and the Founding Members campaign. Every number is a real aggregate from the server;
 * while it loads or fails, the counters show a dash rather than a made-up figure.
 */
export function CommunityStats({ onSample, onRegister }: { onSample: () => void; onRegister: (role?: FoundingRole) => void }) {
  const { user } = useAuth();
  const { stats, failed, live } = useCommunityStats();
  const status = useFoundingStatus(user?.id).data;
  const ref = useRef<HTMLElement>(null);
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined") { setSeen(true); return; }
    const io = new IntersectionObserver(entries => { if (entries.some(e => e.isIntersecting)) { setSeen(true); io.disconnect(); } }, { threshold: 0.3 });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  const view = campaignView(stats?.campaign), copy = sectionCopy(view.open, view.total), cta = foundingCta(view, Boolean(user), status);
  const signedIn = Boolean(user);
  const cell = "group flex min-w-0 flex-col items-center gap-2 px-2 py-1 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary";
  const label = "text-xs font-medium text-foreground underline-offset-4 group-hover:underline sm:text-sm";
  const number = (n: number | undefined) => n === undefined ? <span aria-hidden="true" className="block text-4xl font-bold leading-none text-primary/40 sm:text-5xl">–</span> : <Counter value={n} start={seen} />;
  const people: { role: FoundingRole; name: string; value: number | undefined; hint: string }[] = [
    { role: "client", name: "Clients", value: stats?.clients, hint: signedIn ? "open your dashboard" : "register as a client" },
    { role: "worker", name: "Freelancers", value: stats?.freelancers, hint: signedIn ? "open your dashboard" : "register as a freelancer" },
  ];
  return (
    <section ref={ref} aria-labelledby="community-heading" className="border-b border-border">
      <div className="container px-6 py-12 text-center">
        <p className="flex h-5 items-center justify-center gap-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground" aria-live="off">
          {live && <><span className="relative flex h-2 w-2" aria-hidden="true"><span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-primary opacity-60 motion-reduce:hidden" /><span className="relative inline-flex h-2 w-2 rounded-full bg-primary" /></span>Live community stats</>}
        </p>
        {/* The wording depends on the campaign, so it waits for the real answer instead of flashing the wrong one. */}
        <div className={stats || failed ? undefined : "invisible"}>
          <h2 id="community-heading" className="mt-3 text-3xl font-semibold">{copy.lead}<span className="text-primary">{copy.accent}</span></h2>
          <p className="mt-2 text-muted-foreground">{copy.sub}</p>
        </div>
        <div className="mx-auto mt-8 grid max-w-3xl grid-cols-3 divide-x divide-border">
          {people.map(p => <Link key={p.role} to={counterLink(p.role, signedIn)} onClick={() => { if (!signedIn) onRegister(p.role); }} className={cell}
            aria-label={`${p.value === undefined ? "" : `${formatCount(p.value)} `}${p.name}: ${p.hint}`}>{number(p.value)}<span className={label}>{p.name}</span></Link>)}
          <button type="button" onClick={onSample} className={cell} aria-label={`${stats ? `${formatCount(stats.projects)} ` : ""}Projects Completed: watch a sample project`}>{number(stats?.projects)}<span className={label}>Projects Completed</span></button>
        </div>
        {view.open && <div className="mx-auto mt-8 max-w-xl">
          <div role="progressbar" aria-label="Founding memberships claimed" aria-valuemin={0} aria-valuemax={view.total} aria-valuenow={view.awarded} className="h-1 overflow-hidden rounded-full bg-muted">
            <div className="h-full rounded-full bg-primary transition-[width] duration-700 motion-reduce:transition-none" style={{ width: `${view.percent}%` }} />
          </div>
          <p className="mt-3 text-sm text-muted-foreground"><span className="font-medium text-foreground">{formatCount(view.awarded)} of {formatCount(view.total)}</span> founding memberships claimed · {formatCount(view.remaining)} remaining</p>
          {view.note && <p className="mt-1 text-sm text-muted-foreground">{view.note}</p>}
        </div>}
        <div className="mt-8 flex min-h-11 items-center justify-center">
          {cta.to ? <Button asChild size="lg" className="px-8 text-base"><Link to={cta.to} onClick={() => { if (!signedIn) onRegister(view.openRole ?? undefined); }}>{cta.label}{cta.arrow && <ArrowRight className="h-4 w-4" aria-hidden="true" />}</Link></Button>
            : <p className="inline-flex items-center gap-2 rounded-md border border-primary/60 px-5 py-2.5 font-semibold text-primary"><Medal className="h-4 w-4" aria-hidden="true" />{cta.label}</p>}
        </div>
      </div>
    </section>
  );
}
