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
const LIGHTS = ["festive-red", "festive-gold", "festive-green", "festive-gold", "festive-red", "festive-green", "festive-gold", "festive-red"];

/** Soft snowfall over the signed-in screens during the Christmas season. Decorative only: it never blocks clicks. */
export function FestiveSnow() {
  if (!useFestive()) return null;
  return <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-20 overflow-hidden motion-reduce:hidden">
    {FLAKES.map((f, i) => <span key={i} className="snowflake" style={{ left: `${f.left}%`, fontSize: f.size, animationDuration: `${f.duration}s`, animationDelay: `${f.delay}s`, ["--drift" as string]: `${f.drift}px` }}>❄</span>)}
  </div>;
}

/** A small string of twinkling lights under the logo during the Christmas season. */
export function FestiveLights() {
  if (!useFestive()) return null;
  return <div aria-hidden="true" className="festive-lights -mt-3 px-2">
    {LIGHTS.map((tone, i) => <span key={i} className={`festive-bulb ${tone}`} style={{ animationDelay: `${i * 0.28}s` }} />)}
  </div>;
}

/** A small Santa hat resting on the "F" of the logo; place it inside a `relative` wrapper around the logo image. */
export function SantaHat({ className = "" }: { className?: string }) {
  if (!useFestive()) return null;
  return <svg aria-hidden="true" viewBox="0 0 40 34" className={`santa-hat pointer-events-none absolute ${className}`}>
    <path d="M6 25 C8 12 17 3 27 4 C33 5 37 11 36 19 C33 13 29 11 25 13 C27 17 28 21 28 25 Z" fill="hsl(var(--festive-red))" />
    <path d="M9 22 C12 13 18 8 25 8" fill="none" stroke="hsl(var(--festive-fur) / 0.25)" strokeWidth="1.5" strokeLinecap="round" />
    <rect x="2" y="22" width="29" height="8.5" rx="4.25" fill="hsl(var(--festive-fur))" stroke="hsl(var(--festive-fur-edge))" strokeWidth="0.75" />
    <circle cx="36" cy="21" r="3.6" fill="hsl(var(--festive-fur))" stroke="hsl(var(--festive-fur-edge))" strokeWidth="0.75" />
  </svg>;
}
