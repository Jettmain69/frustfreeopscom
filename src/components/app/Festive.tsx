import { isFestiveSeason } from "@/lib/festive";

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
  if (!isFestiveSeason()) return null;
  return <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-20 overflow-hidden motion-reduce:hidden">
    {FLAKES.map((f, i) => <span key={i} className="snowflake" style={{ left: `${f.left}%`, fontSize: f.size, animationDuration: `${f.duration}s`, animationDelay: `${f.delay}s`, ["--drift" as string]: `${f.drift}px` }}>❄</span>)}
  </div>;
}

/** A small string of twinkling lights under the logo during the Christmas season. */
export function FestiveLights() {
  if (!isFestiveSeason()) return null;
  return <div aria-hidden="true" className="festive-lights -mt-3 px-2">
    {LIGHTS.map((tone, i) => <span key={i} className={`festive-bulb ${tone}`} style={{ animationDelay: `${i * 0.28}s` }} />)}
  </div>;
}
