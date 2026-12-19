/**
 * The visitor's data shapes and the sample journey of the public Connecting experience. No React and no three.js.
 * Registration intent and the temporary draft live in @/lib/intent so the homepage does not load the map data.
 */
import { marketplaceFee } from "@/lib/wallet";
import { COUNTRIES, MARKER_COLORS, STATE_META, latLngToVec, type ArcStyle, type Vec3 } from "./geo";

export type PublicTask = { id: string; title: string; preview: string; category: string; budget: number; currency: string; pricing_type: "fixed" | "hourly"; country: string | null; deadline: string | null; status: "open" };
export type PublicStats = { completed?: number; countries?: number; open?: number };
export type PublicExplore = { enabled: boolean; tasks: PublicTask[]; stats: PublicStats };
export type PublicJourney = { category: string; worker_country: string | null; client_country: string | null; status: "completed" };

/* ---------- Sample journey: illustrative data only, never read from or written to the marketplace ---------- */
export const DEMO_BUDGET = 500;
/** Worker's net on the sample task, from the same fee rule the app previews everywhere. */
export const DEMO_NET = DEMO_BUDGET - marketplaceFee(DEMO_BUDGET);
export const DEMO_SECONDS = 20;
export const DEMO_LABEL = "Sample project — See how it works";
export const DEMO_STEPS = [
  { from: 0, caption: `A client in the United States publishes a $${DEMO_BUDGET} website development project.` },
  { from: 3, caption: "Professionals from India, Canada, and the United Kingdom express interest." },
  { from: 6, caption: "Three connections appear — one for each interested professional." },
  { from: 9, caption: "The client selects a professional from India." },
  { from: 12, caption: "The project is delivered and approved." },
  { from: 15, caption: `$${DEMO_NET} net earnings are credited to the professional's wallet.` },
  { from: 18, caption: "Your next connection starts here." },
] as const;
export const demoStepAt = (sec: number) => { let i = 0; DEMO_STEPS.forEach((s, k) => { if (sec >= s.from) i = k; }); return i; };

type DemoMarker = { id: string; kind: "task" | "worker" | "client"; lat: number; lng: number; color: string; label?: string; dim?: boolean; select: { type: "country"; id: string } };
type DemoArc = { id: string; from: Vec3; to: Vec3; color: string; style: ArcStyle; dim?: boolean; selected?: boolean; replay?: number };
type DemoRipple = { id: string; lat: number; lng: number; color: string };
export type DemoScene = { markers: DemoMarker[]; arcs: DemoArc[]; ripples: DemoRipple[]; focus: { lat: number; lng: number; close?: boolean; key: string } };
const at = (code: string): [number, number] => [COUNTRIES[code][0], COUNTRIES[code][1]];
const WORKERS = ["IN", "CA", "GB"] as const;

/** What the globe shows at a moment of the sample journey. Pure: the same second always gives the same picture. */
export const demoScene = (sec: number): DemoScene => {
  const step = demoStepAt(Math.max(0, Math.min(DEMO_SECONDS, sec)));
  const us = at("US"), v = (p: [number, number]) => latLngToVec(p[0], p[1], 1.012);
  const markers: DemoMarker[] = [{ id: "demo-client", kind: step === 0 ? "task" : "client", lat: us[0], lng: us[1], color: step === 0 ? MARKER_COLORS.task : MARKER_COLORS.client, label: `Sample · $${DEMO_BUDGET}`, select: { type: "country", id: "US" } }];
  const arcs: DemoArc[] = [], ripples: DemoRipple[] = [];
  if (step === 0) ripples.push({ id: "demo-post", lat: us[0], lng: us[1], color: MARKER_COLORS.task });
  if (step >= 1) for (const code of WORKERS) { const p = at(code); markers.push({ id: `demo-${code}`, kind: "worker", lat: p[0], lng: p[1], color: MARKER_COLORS.worker, dim: step >= 3 && code !== "IN", label: step >= 3 && code === "IN" ? "Selected" : undefined, select: { type: "country", id: code } }); }
  if (step === 2) for (const code of WORKERS) arcs.push({ id: `demo-interest-${code}`, from: v(at(code)), to: v(us), color: STATE_META.interest.color, style: STATE_META.interest.style, replay: 1 });
  if (step === 3) { for (const code of WORKERS) if (code !== "IN") arcs.push({ id: `demo-interest-${code}`, from: v(at(code)), to: v(us), color: STATE_META.interest.color, style: STATE_META.interest.style, dim: true }); arcs.push({ id: "demo-active", from: v(at("IN")), to: v(us), color: STATE_META.active.color, style: STATE_META.active.style, selected: true }); }
  if (step === 4 || step === 6) { arcs.push({ id: "demo-done", from: v(at("IN")), to: v(us), color: STATE_META.completed.color, style: STATE_META.completed.style, selected: true }); ripples.push({ id: "demo-done-a", lat: us[0], lng: us[1], color: MARKER_COLORS.hub }, { id: "demo-done-b", lat: at("IN")[0], lng: at("IN")[1], color: MARKER_COLORS.hub }); }
  if (step === 5) { arcs.push({ id: "demo-earn", from: v(us), to: v(at("IN")), color: STATE_META.completed.color, style: "stream", selected: true }); ripples.push({ id: "demo-earn", lat: at("IN")[0], lng: at("IN")[1], color: MARKER_COLORS.hub }); }
  const focus = step === 0 ? { lat: us[0], lng: us[1], key: "demo-us" } : step === 5 ? { lat: at("IN")[0], lng: at("IN")[1], key: "demo-in" } : step === 6 ? { lat: 30, lng: 10, key: "demo-out" } : { lat: 58, lng: -20, key: "demo-wide" };
  return { markers, arcs, ripples, focus };
};
