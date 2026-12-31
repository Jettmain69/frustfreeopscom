import { useEffect, useId, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { RotateCw } from "lucide-react";
import logoFull from "@/assets/logo-full.svg";
import { cn } from "@/lib/utils";
import { BENEFITS, BENEFITS_NOTE, LAUREL_LEAVES, ROLE_LABEL, STATUS_LABEL, type CardDetails, type MembershipStatus } from "@/lib/founding";
import { drawCardGlobe, globeTurn, loadGlobeDots } from "@/lib/founding-globe";

export function Laurel({ className }: { className?: string }) {
  return <svg viewBox="0 0 48 48" className={className} aria-hidden="true" fill="currentColor">{LAUREL_LEAVES.map((l, i) => <ellipse key={i} rx="4.6" ry="2" transform={`translate(${l.x.toFixed(2)} ${l.y.toFixed(2)}) rotate(${l.rotate.toFixed(1)})`} />)}</svg>;
}

const MAX_TILT = 9;
type Props = { details: CardDetails; status?: MembershipStatus | null; awardedOn?: string | null; className?: string; showFlipButton?: boolean; benefits?: string[] };

/**
 * The FrustFreeOps digital membership card. Front: name, role, membership number. Back: the benefits and, for a holder, the record.
 * Movement is CSS transforms only; the small globe is a 2D drawing that stops while the card is off screen or motion is reduced.
 */
export function MembershipCard({ details, status, awardedOn, className, showFlipButton = true, benefits = BENEFITS }: Props) {
  const [flipped, setFlipped] = useState(false);
  const [live, setLive] = useState(false);
  const scene = useRef<HTMLDivElement>(null), globe = useRef<HTMLCanvasElement>(null);
  const drag = useRef<{ x: number; swiped: boolean } | null>(null);
  const id = useId();

  useEffect(() => {
    const el = scene.current;
    if (!el || typeof IntersectionObserver === "undefined") { setLive(true); return; }
    const io = new IntersectionObserver(entries => setLive(entries.some(e => e.isIntersecting)), { threshold: 0.1 });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  // The globe: drawn once, then turned very slowly while the card is on screen.
  useEffect(() => {
    const canvas = globe.current;
    if (!canvas || !live) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const still = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
    let land: Float32Array | null = null, timer: number | undefined, stopped = false;
    const started = performance.now();
    const draw = () => {
      const side = Math.round(canvas.clientWidth * Math.min(2, window.devicePixelRatio || 1));
      if (!side) return;
      if (canvas.width !== side) { canvas.width = side; canvas.height = side; }
      ctx.clearRect(0, 0, side, side);
      drawCardGlobe(ctx, side / 2, side / 2, side * 0.4, globeTurn(still ? 0 : performance.now() - started), land);
    };
    draw();
    void loadGlobeDots().then(d => { if (stopped) return; land = d; draw(); if (!still && d) timer = window.setInterval(draw, 120); });
    window.addEventListener("resize", draw);
    return () => { stopped = true; window.clearInterval(timer); window.removeEventListener("resize", draw); };
  }, [live]);

  const flip = () => setFlipped(f => !f);
  const tilt = (e: PointerEvent<HTMLDivElement>) => {
    const el = scene.current;
    if (!el || e.pointerType !== "mouse") return;
    const box = el.getBoundingClientRect(), px = (e.clientX - box.left) / box.width, py = (e.clientY - box.top) / box.height;
    el.dataset.tilting = "true";
    el.style.setProperty("--fm-ry", `${((px - 0.5) * 2 * MAX_TILT).toFixed(2)}deg`);
    el.style.setProperty("--fm-rx", `${((0.5 - py) * 2 * MAX_TILT).toFixed(2)}deg`);
    el.style.setProperty("--fm-mx", `${(px * 100).toFixed(1)}%`);
    el.style.setProperty("--fm-my", `${(py * 100).toFixed(1)}%`);
  };
  // Back to the resting pose set in CSS.
  const rest = () => { const el = scene.current; if (!el) return; el.dataset.tilting = "false"; el.style.removeProperty("--fm-rx"); el.style.removeProperty("--fm-ry"); };
  const down = (e: PointerEvent<HTMLDivElement>) => { drag.current = { x: e.clientX, swiped: false }; };
  const up = (e: PointerEvent<HTMLDivElement>) => { const d = drag.current; if (d && Math.abs(e.clientX - d.x) > 40) { d.swiped = true; flip(); } };
  const click = () => { if (drag.current?.swiped) { drag.current = null; return; } flip(); };
  const key = (e: KeyboardEvent<HTMLDivElement>) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); flip(); } };
  const holder = !details.preview;

  return (
    <div className={cn("w-full", className)}>
      <div ref={scene} className="fm-scene" data-live={live} onPointerMove={tilt} onPointerLeave={rest}>
        <div className="fm-float"><div className="fm-tilt">
          <div id={id} role="button" tabIndex={0} aria-pressed={flipped} aria-label={`FrustFreeOps membership card, ${flipped ? "benefits side" : "front"} showing. Activate to flip.`}
            className="fm-card" data-flipped={flipped} onClick={click} onKeyDown={key} onPointerDown={down} onPointerUp={up}>
            <div className="fm-face fm-front" aria-hidden={flipped}>
              <canvas ref={globe} className="fm-globe" aria-hidden="true" />
              <img src={logoFull} alt="FrustFreeOps" className="fm-logo" draggable={false} />
              <div key={`${details.role}-${details.code}`} className="fm-swap">
                <p className="fm-name">{details.name}</p>
                <div className="fm-rank">
                  <Laurel className="fm-laurel" />
                  <span className="fm-rule" aria-hidden="true" />
                  <div><p className="fm-title">Founding Member</p><p className="fm-role">{ROLE_LABEL[details.role]}</p></div>
                </div>
                <div className="fm-foot">
                  <p className="fm-code">{details.code}</p>
                  <p className="fm-since">{details.since ? `Member since ${details.since}` : "Membership preview"}</p>
                </div>
              </div>
              <div className="fm-shine" aria-hidden="true" />
            </div>
            <div className="fm-face fm-back" aria-hidden={!flipped}>
              <p className="fm-back-title"><Laurel className="fm-back-laurel" />Founding Member Benefits</p>
              <ul className="fm-benefits">{benefits.map(b => <li key={b}>{b}</li>)}</ul>
              {holder && <dl className="fm-record">
                <div><dt>Membership ID</dt><dd>{details.code}</dd></div>
                <div><dt>Awarded</dt><dd>{awardedOn ?? details.since}</dd></div>
                <div><dt>Role</dt><dd>{ROLE_LABEL[details.role]}</dd></div>
                <div><dt>Status</dt><dd>{STATUS_LABEL[status ?? "active"]}</dd></div>
              </dl>}
              <p className="fm-note">{BENEFITS_NOTE}</p>
              <div className="fm-shine" aria-hidden="true" />
            </div>
          </div>
        </div></div>
        <div className="fm-shadow" aria-hidden="true" />
      </div>
      {showFlipButton && <div className="mt-5 flex justify-center">
        <button type="button" aria-controls={id} onClick={flip} className="inline-flex min-h-9 items-center gap-2 rounded-md px-3 text-sm font-medium text-muted-foreground transition-colors hover:text-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"><RotateCw className="h-4 w-4" aria-hidden="true" />Flip Card</button>
      </div>}
    </div>
  );
}
