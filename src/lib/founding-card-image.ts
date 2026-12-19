import logoFull from "@/assets/logo-full.svg";
import { LAUREL_LEAVES, ROLE_LABEL, type CardDetails } from "@/lib/founding";
import { drawCardGlobe, GLOBE_TURN, loadGlobeDots } from "@/lib/founding-globe";

export const CARD_IMAGE = { width: 1600, height: 1000 };
const FONT = "Inter, system-ui, sans-serif";

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}
const spaced = (ctx: CanvasRenderingContext2D, px: number) => { (ctx as unknown as { letterSpacing: string }).letterSpacing = `${px}px`; };

/**
 * The member's card as a 1600 x 1000 PNG, drawn from the same details the on-screen card shows:
 * name, role, membership number and month of award. Nothing else about the account goes into the image.
 */
export async function renderCardPng(d: CardDetails): Promise<Blob> {
  const { width: W, height: H } = CARD_IMAGE;
  const canvas = document.createElement("canvas");
  canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("This browser cannot draw the card image");
  const logo = new Image();
  logo.src = logoFull;
  const [land] = await Promise.all([
    loadGlobeDots(), logo.decode().catch(() => undefined),
    document.fonts?.load(`italic 700 80px ${FONT}`).catch(() => undefined), document.fonts?.load(`600 40px ${FONT}`).catch(() => undefined),
  ]);

  ctx.fillStyle = "#080808"; ctx.fillRect(0, 0, W, H);
  const w = 1520, h = Math.round(w / 1.586), x = (W - w) / 2, y = (H - h) / 2, radius = 58;
  // Soft shadow under the card.
  ctx.save(); ctx.shadowColor = "rgba(0,0,0,0.85)"; ctx.shadowBlur = 50; ctx.shadowOffsetY = 18; roundRect(ctx, x, y, w, h, radius); ctx.fillStyle = "#111111"; ctx.fill(); ctx.restore();
  ctx.save(); roundRect(ctx, x, y, w, h, radius); ctx.clip();
  const base = ctx.createLinearGradient(x, y, x + w, y + h);
  base.addColorStop(0, "#181818"); base.addColorStop(0.55, "#111111"); base.addColorStop(1, "#0b0b0b");
  ctx.fillStyle = base; ctx.fillRect(x, y, w, h);
  // Brushed texture: fine horizontal strokes of uneven strength, the same every time.
  let seed = 7;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let ly = y; ly < y + h; ly += 2) { ctx.fillStyle = `rgba(255,255,255,${(0.006 + rand() * 0.022).toFixed(3)})`; ctx.fillRect(x, ly, w, 1); }
  const warm = ctx.createRadialGradient(x + w * 0.78, y + h * 0.5, 40, x + w * 0.78, y + h * 0.5, w * 0.62);
  warm.addColorStop(0, "rgba(255,184,0,0.20)"); warm.addColorStop(1, "rgba(255,184,0,0)");
  ctx.fillStyle = warm; ctx.fillRect(x, y, w, h);
  drawCardGlobe(ctx, x + w * 0.8, y + h * 0.52, h * 0.57, GLOBE_TURN, land, true);
  // Keeps the text side calm where the globe fades in.
  const fade = ctx.createLinearGradient(x + w * 0.36, 0, x + w * 0.54, 0);
  fade.addColorStop(0, "rgba(17,17,17,0.9)"); fade.addColorStop(1, "rgba(17,17,17,0)");
  ctx.fillStyle = fade; ctx.fillRect(x, y, w * 0.54, h);

  const left = x + 97;
  if (logo.naturalWidth) { const lh = 82; ctx.drawImage(logo, left, y + 100, (logo.naturalWidth / logo.naturalHeight) * lh, lh); }
  else { ctx.fillStyle = "#FFFFFF"; ctx.font = `700 60px ${FONT}`; ctx.fillText("FrustFreeOps", left, y + 160); }
  ctx.textBaseline = "alphabetic";
  let size = 90;
  do { ctx.font = `italic 700 ${size}px ${FONT}`; size -= 4; } while (ctx.measureText(d.name).width > w * 0.5 && size > 40);
  ctx.fillStyle = "#FFFFFF"; ctx.fillText(d.name, left, y + 400);
  // Laurel, divider, title and role.
  const ls = 2.35, rowY = y + 540;
  ctx.fillStyle = "#FFD43B";
  for (const leaf of LAUREL_LEAVES) { ctx.beginPath(); ctx.ellipse(left + leaf.x * ls, rowY + leaf.y * ls, 4.6 * ls, 2 * ls, (leaf.rotate * Math.PI) / 180, 0, Math.PI * 2); ctx.fill(); }
  const rule = ctx.createLinearGradient(0, rowY, 0, rowY + 106);
  rule.addColorStop(0, "#FFE6A3"); rule.addColorStop(1, "#FFB800");
  ctx.fillStyle = rule; ctx.globalAlpha = 0.7; ctx.fillRect(left + 48 * ls + 30, rowY + 3, 2, 106); ctx.globalAlpha = 1;
  const tx = left + 48 * ls + 62;
  ctx.fillStyle = "#FFFFFF"; ctx.font = `italic 700 54px ${FONT}`; ctx.fillText("Founding Member", tx, rowY + 52);
  ctx.fillStyle = "#FFD43B"; ctx.font = `italic 700 34px ${FONT}`; spaced(ctx, 8); ctx.fillText(ROLE_LABEL[d.role], tx, rowY + 102);
  ctx.fillStyle = "#FFE6A3"; ctx.font = `600 52px ${FONT}`; spaced(ctx, 6); ctx.fillText(d.code, left, y + h - 132);
  spaced(ctx, 0);
  ctx.fillStyle = "#B8B8B8"; ctx.font = `400 31px ${FONT}`; ctx.fillText(d.since ? `Member since ${d.since}` : "Membership preview", left, y + h - 84);
  ctx.restore();
  // Thin metallic edge.
  const edge = ctx.createLinearGradient(x, y, x + w, y + h);
  edge.addColorStop(0, "#FFE6A3"); edge.addColorStop(0.35, "#FFB800"); edge.addColorStop(0.7, "#7a5a0a"); edge.addColorStop(1, "#FFD43B");
  ctx.strokeStyle = edge; ctx.lineWidth = 3; roundRect(ctx, x + 1.5, y + 1.5, w - 3, h - 3, radius); ctx.stroke();

  return new Promise<Blob>((resolve, reject) => canvas.toBlob(b => (b ? resolve(b) : reject(new Error("The card image could not be created"))), "image/png"));
}
