import { useEffect, useState } from "react";
import { isFestiveSeason } from "@/lib/festive";

/** Whether the decorations are on; re-checked every 20 seconds so they vanish at the end time without a reload. */
function useFestive() {
  const [on, setOn] = useState(() => isFestiveSeason());
  useEffect(() => {
    if (!on) return;
    const timer = window.setInterval(() => { if (!isFestiveSeason()) setOn(false); }, 20_000);
    return () => window.clearInterval(timer);
  }, [on]);
  return on;
}

// Fixed positions so the snowfall looks the same on every render and never jumps.
const FLAKES = Array.from({ length: 26 }, (_, i) => ({
  left: (i * 37 + 11) % 100,
  size: 10 + ((i * 7) % 12),
  duration: 11 + ((i * 5) % 11),
  delay: -((i * 13) % 20),
  drift: ((i * 17) % 60) - 30,
}));
// Bells along the garland: size in px, how far each hangs, and its place in the swing.
const BELLS = [
  { size: 15, drop: 2, delay: 0 },
  { size: 19, drop: 7, delay: 0.5 },
  { size: 23, drop: 10, delay: 0.2, bow: true },
  { size: 19, drop: 7, delay: 0.7 },
  { size: 15, drop: 2, delay: 0.35 },
];

/** Soft snowfall over the signed-in screens during the Christmas season. Decorative only: it never blocks clicks. */
export function FestiveSnow() {
  if (!useFestive()) return null;
  return <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-20 overflow-hidden motion-reduce:hidden">
    {FLAKES.map((f, i) => <span key={i} className="snowflake" style={{ left: `${f.left}%`, fontSize: f.size, animationDuration: `${f.duration}s`, animationDelay: `${f.delay}s`, ["--drift" as string]: `${f.drift}px` }}>❄</span>)}
  </div>;
}

/** A garland of gently swinging jingle bells under the logo during the Christmas season. */
export function FestiveBells() {
  if (!useFestive()) return null;
  return <div aria-hidden="true" className="festive-bells -mt-3 px-3">
    {BELLS.map((bell, i) => <span key={i} className="festive-bell" style={{ marginTop: bell.drop, animationDelay: `${bell.delay}s` }}>
      <svg viewBox="0 0 20 25" width={bell.size} height={bell.size * 1.25}>
        <line x1="10" y1="0" x2="10" y2="4" stroke="hsl(var(--festive-gold-deep))" strokeWidth="1" />
        <path d="M10 5 C5.6 5 4.6 9.8 4.6 13 C4.6 16 3.2 17.6 2 18.8 H18 C16.8 17.6 15.4 16 15.4 13 C15.4 9.8 14.4 5 10 5 Z" fill="hsl(var(--festive-gold))" />
        <path d="M7.4 8 C6.4 9.6 6.2 12 6.3 14.4" fill="none" stroke="hsl(var(--festive-fur) / 0.7)" strokeWidth="1.1" strokeLinecap="round" />
        <rect x="1.4" y="18.2" width="17.2" height="2.4" rx="1.2" fill="hsl(var(--festive-gold-deep))" />
        <circle cx="10" cy="22.4" r="1.9" fill="hsl(var(--festive-gold-deep))" />
        {bell.bow && <g fill="hsl(var(--festive-red))"><path d="M10 5 L3.6 1.6 C2.6 3.4 2.8 6 3.8 7.6 Z" /><path d="M10 5 L16.4 1.6 C17.4 3.4 17.2 6 16.2 7.6 Z" /><circle cx="10" cy="5" r="1.7" /></g>}
      </svg>
    </span>)}
  </div>;
}

/** A small Santa hat resting on the "F" of the logo; place it inside a `relative` wrapper around the logo image. */
export function SantaHat({ className = "" }: { className?: string }) {
  if (!useFestive()) return null;
  return <svg aria-hidden="true" viewBox="0 0 40 34" className={`santa-hat pointer-events-none absolute ${className}`}>
    <g transform="translate(40 0) scale(-1 1)">
      <path d="M6 25 C8 12 17 3 27 4 C33 5 37 11 36 19 C33 13 29 11 25 13 C27 17 28 21 28 25 Z" fill="hsl(var(--festive-red))" />
      <path d="M9 22 C12 13 18 8 25 8" fill="none" stroke="hsl(var(--festive-fur) / 0.25)" strokeWidth="1.5" strokeLinecap="round" />
      <rect x="2" y="22" width="29" height="8.5" rx="4.25" fill="hsl(var(--festive-fur))" stroke="hsl(var(--festive-fur-edge))" strokeWidth="0.75" />
      <circle cx="36" cy="21" r="3.6" fill="hsl(var(--festive-fur))" stroke="hsl(var(--festive-fur-edge))" strokeWidth="0.75" />
    </g>
  </svg>;
}
