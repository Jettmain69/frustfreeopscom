// The small dotted globe on the membership card: plain 2D drawing of the same land dots the Connecting globe uses.
// No WebGL and no image of a globe; the land data arrives lazily so nothing on the page waits for it.
let dots: Promise<Float32Array | null> | undefined;
export const loadGlobeDots = () => (dots ??= import("@/components/connecting/land").then(m => m.loadLand(2.3)).then(l => l.positions).catch(() => null));

/** Resting view: the Americas face the viewer, as on the owner's reference card. */
export const GLOBE_TURN = 0.05;
/** The card's slow movement: it sways between the Americas and Europe/Africa, so land always faces the viewer. */
export const globeTurn = (ms: number) => -0.85 + 0.9 * Math.cos(ms / 14000);

/** Draws the globe turned by `turn` radians. Without `land` it still draws the lit sphere, so the card never shows a hole. */
export function drawCardGlobe(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number, turn: number, land: Float32Array | null, fine = false) {
  const halo = ctx.createRadialGradient(cx, cy, r * 0.8, cx, cy, r * 1.22);
  halo.addColorStop(0, "rgba(255,184,0,0.16)"); halo.addColorStop(1, "rgba(255,184,0,0)");
  ctx.fillStyle = halo; ctx.beginPath(); ctx.arc(cx, cy, r * 1.22, 0, Math.PI * 2); ctx.fill();
  const body = ctx.createRadialGradient(cx - r * 0.45, cy - r * 0.5, r * 0.1, cx, cy, r);
  body.addColorStop(0, "#231b06"); body.addColorStop(0.6, "#120f06"); body.addColorStop(1, "#090909");
  ctx.fillStyle = body; ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
  const rim = ctx.createLinearGradient(cx - r, cy - r, cx + r, cy + r);
  rim.addColorStop(0, "rgba(255,230,163,0.95)"); rim.addColorStop(0.45, "rgba(255,184,0,0.55)"); rim.addColorStop(1, "rgba(255,212,59,0.18)");
  ctx.strokeStyle = rim; ctx.lineWidth = Math.max(1, r * 0.014); ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();
  // Faint latitude lines, as on the reference card.
  ctx.save(); ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.clip();
  ctx.strokeStyle = "rgba(255,212,59,0.10)"; ctx.lineWidth = Math.max(0.5, r * 0.003);
  for (let lat = -60; lat <= 60; lat += 20) { const a = (lat * Math.PI) / 180; ctx.beginPath(); ctx.ellipse(cx, cy - Math.sin(a) * r * 0.925, Math.cos(a) * r, Math.cos(a) * r * 0.37, 0, 0, Math.PI * 2); ctx.stroke(); }
  ctx.restore();
  if (!land) return;
  const ct = Math.cos(turn), st = Math.sin(turn), tilt = 0.38, cx2 = Math.cos(tilt), sx2 = Math.sin(tilt);
  ctx.fillStyle = "#FFD43B";
  for (let i = 0; i < land.length; i += 3) {
    const x = land[i], y = land[i + 1], z = land[i + 2];
    const x1 = x * ct + z * st, z1 = -x * st + z * ct, y1 = y * cx2 - z1 * sx2, depth = y * sx2 + z1 * cx2;
    if (depth <= 0.03) continue;
    const size = r * 0.0135 * (0.55 + 0.45 * depth), px = cx + x1 * r * 0.985, py = cy - y1 * r * 0.985;
    ctx.globalAlpha = 0.25 + 0.7 * depth;
    if (fine) { ctx.beginPath(); ctx.arc(px, py, size / 2, 0, Math.PI * 2); ctx.fill(); } else ctx.fillRect(px - size / 2, py - size / 2, size, size);
  }
  ctx.globalAlpha = 1;
}
