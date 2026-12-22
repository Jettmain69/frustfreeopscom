/**
 * Pure rules for the Connecting globe: where things sit, how connections look and what a withdrawal shows.
 * No React and no three.js here, so every rule can be tested on its own.
 * Country points are centroids from Natural Earth (public domain, via world-atlas); a marker is an illustration
 * inside a country, never a member's real location.
 */
import countriesJson from "./countries.json";
import statesJson from "./states.json";

export type Vec3 = [number, number, number];
/** ISO alpha-2 code -> [lat, lng, ISO numeric id, spread in degrees for illustrative markers]. */
export const COUNTRIES = countriesJson as unknown as Record<string, [number, number, string, number]>;
const BY_NUMERIC = new Map(Object.entries(COUNTRIES).map(([code, c]) => [c[2], code]));
export const codeFromNumeric = (id: string | number | undefined) => (id === undefined ? null : BY_NUMERIC.get(String(id).padStart(3, "0")) ?? null);

export const countryCode = (value: string | null | undefined) => {
  const code = value?.trim().toUpperCase() ?? "";
  return COUNTRIES[code] ? code : null;
};
export const countryName = (code: string | null | undefined) => {
  if (!code) return "Location unavailable";
  try { return new Intl.DisplayNames(undefined, { type: "region" }).of(code) ?? code; } catch { return code; }
};

const RAD = Math.PI / 180;
export const latLngToVec = (lat: number, lng: number, radius = 1): Vec3 => {
  const phi = (90 - lat) * RAD, theta = (lng + 180) * RAD;
  return [-radius * Math.sin(phi) * Math.cos(theta), radius * Math.cos(phi), radius * Math.sin(phi) * Math.sin(theta)];
};
export const vecToLatLng = ([x, y, z]: Vec3): [number, number] => {
  const r = Math.hypot(x, y, z) || 1;
  let lng = Math.atan2(z, -x) / RAD - 180;
  if (lng < -180) lng += 360;
  return [90 - Math.acos(Math.max(-1, Math.min(1, y / r))) / RAD, lng];
};
export const angleBetween = (a: Vec3, b: Vec3) => {
  const la = Math.hypot(...a) || 1, lb = Math.hypot(...b) || 1;
  return Math.acos(Math.max(-1, Math.min(1, (a[0] * b[0] + a[1] * b[1] + a[2] * b[2]) / (la * lb))));
};

/** A small repeatable number in [0, 1) from a string, so a marker keeps its place between visits. */
export const stableUnit = (key: string, salt = 0) => {
  let h = 2166136261 ^ salt;
  for (let i = 0; i < key.length; i++) { h ^= key.charCodeAt(i); h = Math.imul(h, 16777619); }
  return ((h >>> 0) % 100000) / 100000;
};

type Region = [string, string[], [number, number], number];
// Natural Earth admin-1 (public domain). Centres and conservative interior radii
// are derived from boundaries, never from member addresses or city information.
const REGIONS = statesJson as Region[];
const normaliseState = (s: string) => s.trim().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const REGION_ALIASES = new Map<string, Region | null>();
for (const region of REGIONS) for (const name of region[1]) {
  const key = `${region[0]}:${normaliseState(name)}`;
  if (!REGION_ALIASES.has(key)) REGION_ALIASES.set(key, region);
  else if (REGION_ALIASES.get(key) !== region) REGION_ALIASES.set(key, null);
}
export const stateRegion = (country: string | null | undefined, state: string | null | undefined) => {
  const code = countryCode(country), name = state ? normaliseState(state) : "";
  return name ? REGION_ALIASES.get(`${code}:${name}`) ?? null : null;
};
export const locationName = (country: string | null | undefined, state?: string | null) => [state?.trim(), countryName(countryCode(country))].filter(Boolean).join(", ");
export const locationLatLng = (country: string | null | undefined, state: string | null | undefined, key: string): [number, number] | null => {
  const region = stateRegion(country, state);
  if (!region) return markerLatLng(countryCode(country), key);
  const [, , [lat, lng], radius] = region;
  const angle = stableUnit(key, 1) * Math.PI * 2;
  const distance = radius * (0.3 + 0.4 * stableUnit(key, 2));
  return [lat + Math.sin(angle) * distance, lng + Math.cos(angle) * distance];
};
export const connectionJourney = (c: Pick<Connection, "id" | "task_id" | "worker_country" | "client_country" | "worker_state" | "client_state">) => {
  const workerRegion = stateRegion(c.worker_country, c.worker_state), clientRegion = stateRegion(c.client_country, c.client_state);
  const from = locationLatLng(c.worker_country, c.worker_state, `w:${c.id}`), to = locationLatLng(c.client_country, c.client_state, c.task_id);
  return { from, to, sameState: Boolean(workerRegion && workerRegion === clientRegion), statePrecise: Boolean(workerRegion && clientRegion) };
};

/**
 * An illustrative point inside a country for one record. The same key always lands on the same point,
 * different keys land apart, and the point stays within the country's spread around its centroid.
 */
export const markerLatLng = (code: string | null | undefined, key: string): [number, number] | null => {
  const c = code ? COUNTRIES[code] : undefined;
  if (!c) return null;
  const angle = stableUnit(key, 1) * Math.PI * 2, dist = (0.25 + 0.75 * Math.sqrt(stableUnit(key, 2))) * c[3];
  const lat = Math.max(-85, Math.min(85, c[0] + Math.sin(angle) * dist));
  return [lat, c[1] + (Math.cos(angle) * dist) / Math.max(0.2, Math.cos(lat * RAD))];
};

/**
 * The curve of a connection: a raised arc from a to b. Longer trips rise higher.
 * Endpoints stay exact, including short domestic journeys; coincident endpoints rise and return in place.
 */
export const arcPoints = (from: Vec3, to: Vec3, segments = 48): Vec3[] => {
  const a = from, b = to;
  const ra = Math.hypot(...a), rb = Math.hypot(...b), omega = angleBetween(a, b), sin = Math.sin(omega);
  const lift = 0.04 + 0.2 * (omega / Math.PI);
  const points: Vec3[] = [];
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const wa = sin < 1e-6 ? 1 - t : Math.sin((1 - t) * omega) / sin, wb = sin < 1e-6 ? t : Math.sin(t * omega) / sin;
    const d: Vec3 = [a[0] / ra * wa + b[0] / rb * wb, a[1] / ra * wa + b[1] / rb * wb, a[2] / ra * wa + b[2] / rb * wb];
    const len = Math.hypot(...d) || 1, radius = ra + (rb - ra) * t + lift * Math.sin(Math.PI * t);
    points.push([d[0] / len * radius, d[1] / len * radius, d[2] / len * radius]);
  }
  return points;
};

export type ConnectionState = "interest" | "agreement" | "active" | "review" | "revision" | "dispute" | "completed" | "resolved";
export type ArcStyle = "dotted" | "dashed" | "solid" | "breathing" | "returning" | "suspended" | "stream";
/** Colour is never the only signal: every state has a label and its own line style. */
export const STATE_META: Record<ConnectionState, { label: string; color: string; style: ArcStyle; note: string }> = {
  interest: { label: "Interest submitted", color: "#FFB000", style: "dotted", note: "Waiting for the client's decision." },
  agreement: { label: "Awaiting agreement", color: "#FFF4D6", style: "dashed", note: "Both sides still need to agree before work starts." },
  active: { label: "Work in progress", color: "#34D399", style: "solid", note: "Connection established." },
  review: { label: "Awaiting client review", color: "#FB923C", style: "breathing", note: "Work submitted — Awaiting client review." },
  revision: { label: "Revision requested", color: "#F59E0B", style: "returning", note: "The client asked for changes." },
  dispute: { label: "Under review", color: "#EF4444", style: "suspended", note: "A dispute is open. The team is reviewing it and payment stays on hold." },
  completed: { label: "Completed", color: "#FFE6A3", style: "solid", note: "Project completed successfully." },
  // A dispute the team closed without a wallet credit on record: shown neutrally, never as a completed, paid project.
  resolved: { label: "Dispute resolved", color: "#A3A3A3", style: "dashed", note: "The team resolved this dispute. Open the task to see the outcome." },
};
export const MARKER_COLORS = { task: "#FFD43B", worker: "#3B82F6", client: "#A855F7", hub: "#FFD43B" } as const;
export const isOpenState = (s: ConnectionState) => s !== "completed" && s !== "resolved";

export type GlobeTask = { id: string; title: string; description: string; category: string; tags: string[] | null; price: number; deadline: string | null; created_at: string; client_name: string; country: string | null; state?: string | null; is_funded: boolean; pricing_type: string | null; hourly_rate: number | null; max_hours: number | null; has_plan: boolean; awaiting_decision: boolean; declined: boolean };
export type MyTask = { id: string; title: string; category: string; price: number; deadline: string | null; created_at: string; is_funded: boolean; pricing_type: string | null; hourly_rate: number | null; max_hours: number | null; platform_fee: number | null; country: string | null; state?: string | null; interest_count: number };
export type Connection = { id: string; kind: "interest" | "task"; state: ConnectionState; task_id: string; title: string; category: string; price: number; pricing_type: string | null; hourly_rate: number | null; max_hours: number | null; deadline: string | null; at: string; review_due: string | null; side: "client" | "worker"; other_id: string | null; other_name: string; other_country: string | null; other_state?: string | null; client_state?: string | null; worker_state?: string | null; client_country: string | null; worker_country: string | null; credited?: boolean };
export type CountryStat = { code: string; open_tasks: number; workers: number | null; clients: number | null };
export type Overview = { role: "client" | "worker" | null; country: string | null; state?: string | null; tasks: GlobeTask[]; my_tasks: MyTask[]; countries: CountryStat[]; connections: Connection[] };

export type ConnectionLineFilters = { hiddenStates: ConnectionState[] };
/** Display-only: filters never remove records from connection/history lists. */
export const filterConnectionLines = (connections: Connection[], filters: ConnectionLineFilters) => connections.filter(c => !filters.hiddenStates.includes(c.state));
export const connectingProjectHref = (taskId: string) => `/dashboard?${new URLSearchParams({ task: taskId, fromConnecting: "1" })}`;

export type GlobeFilters = { q: string; category: string; type: "" | "fixed" | "hourly"; scope: "" | "domestic" | "international"; country: string; band: string; mine: boolean; recent: boolean };
export const EMPTY_FILTERS: GlobeFilters = { q: "", category: "", type: "", scope: "", country: "", band: "", mine: false, recent: false };
export const filtersActive = (f: GlobeFilters) => Boolean(f.q || f.category || f.type || f.scope || f.country || f.band || f.mine || f.recent);
const RECENT_MS = 48 * 3600_000;
/** One filter for the globe and the list, so both always show the same tasks. `inBand` is the shared price-range rule. */
export const filterGlobeTasks = (tasks: GlobeTask[], f: GlobeFilters, myCountry: string | null, inBand: (price: number, band: string) => boolean, now = Date.now()) => {
  const q = f.q.trim().toLowerCase();
  return tasks.filter(t => {
    const hourly = t.pricing_type === "hourly";
    if (q && !`${t.title} ${t.category} ${(t.tags ?? []).join(" ")}`.toLowerCase().includes(q)) return false;
    if (f.category && t.category !== f.category) return false;
    if (f.type && (f.type === "hourly") !== hourly) return false;
    if (f.country && countryCode(t.country) !== f.country) return false;
    if (f.scope === "domestic" && (!myCountry || countryCode(t.country) !== myCountry)) return false;
    if (f.scope === "international" && (!myCountry || !countryCode(t.country) || countryCode(t.country) === myCountry)) return false;
    if (f.band && !inBand(Number(t.price), f.band)) return false;
    if (f.mine && !t.awaiting_decision) return false;
    if (f.recent && now - new Date(t.created_at).getTime() > RECENT_MS) return false;
    return true;
  });
};

/** History figures come only from the member's own finished connections. */
export const historyStats = (connections: Connection[]) => {
  const done = connections.filter(c => c.state === "completed"), open = connections.filter(c => isOpenState(c.state));
  const domestic = done.filter(c => c.client_country && c.client_country === c.worker_country).length;
  const known = done.filter(c => c.client_country && c.worker_country).length;
  const partners = new Map<string, number>();
  for (const c of done) partners.set(c.other_name, (partners.get(c.other_name) ?? 0) + 1);
  return {
    completed: done.length, active: open.length, total: connections.length,
    countries: new Set(done.map(c => c.other_country).filter(Boolean)).size,
    domestic, international: known - domestic,
    repeat: [...partners.values()].filter(n => n > 1).length,
  };
};

export type WithdrawalRow = { id: string; amount: number; currency: string | null; status: string; requested_at: string; completed_at: string | null; whop_transfer_id: string | null; whop_payout_id: string | null; wallet_restored_at: string | null; reconciliation_required: boolean | null; reversed_at: string | null };
export type WithdrawalTone = "moving" | "done" | "review" | "returned";
/**
 * What a withdrawal shows, read only from its stored record. Nothing here advances a payout:
 * a step is ticked only when the record proves it, and "completed" only when the provider confirmed it.
 */
export const withdrawalView = (row: WithdrawalRow): { message: string; tone: WithdrawalTone; steps: { label: string; done: boolean }[] } => {
  const returned = Boolean(row.wallet_restored_at) || row.status === "recovered";
  const completed = row.status === "completed" && !returned;
  const steps = [
    { label: "Withdrawal requested", done: true },
    { label: "Balance reserved", done: !returned },
    { label: "Payout account funded", done: Boolean(row.whop_transfer_id) && !returned },
    { label: "Bank payout processing", done: Boolean(row.whop_payout_id) && !returned },
    { label: "Payout completed", done: completed },
  ];
  let message: string, tone: WithdrawalTone = "moving";
  if (returned) { message = "Your balance has been restored to your wallet."; tone = "returned"; }
  else if (row.status === "reversal_pending") { message = "Your returned funds are being reconciled."; tone = "review"; }
  else if (row.status === "manual_review") { message = "Your withdrawal requires additional review."; tone = "review"; }
  else if (row.status === "failed") { message = "This withdrawal did not go through. We are verifying your withdrawal status."; tone = "review"; }
  else if (row.reconciliation_required && !completed) { message = "We are verifying your withdrawal status."; tone = "review"; }
  else if (completed) { message = "Your payout has been completed."; tone = "done"; }
  else if (row.whop_payout_id) message = "Your bank payout is being processed.";
  else if (row.whop_transfer_id) message = "Funds have been transferred to your payout account.";
  else if (row.status === "processing") message = "Your withdrawal is being processed.";
  else message = "Your withdrawal request has been received. Your withdrawal amount has been reserved.";
  return { message, tone, steps };
};

export type ConnectingView = "explore" | "my-connections" | "history" | "earnings" | "withdrawal";
export const CONNECTING_VIEWS: ConnectingView[] = ["explore", "my-connections", "history", "earnings", "withdrawal"];
export const parseView = (value: string | null): ConnectingView => (CONNECTING_VIEWS as string[]).includes(value ?? "") ? (value as ConnectingView) : "explore";
export const isUuid = (value: string | null | undefined): value is string => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value ?? "");
