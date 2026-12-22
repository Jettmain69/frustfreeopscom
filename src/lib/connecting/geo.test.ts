import { describe, expect, it } from "vitest";
import { EMPTY_FILTERS, angleBetween, arcPoints, connectingProjectHref, countryCode, filterConnectionLines, filterGlobeTasks, historyStats, latLngToVec, markerLatLng, vecToLatLng, withdrawalView, type Connection, type GlobeTask, type WithdrawalRow } from "./geo";

const task = (over: Partial<GlobeTask>): GlobeTask => ({ id: "t", title: "Edit a video", description: "", category: "Video Editing", tags: [], price: 50, deadline: null, created_at: new Date().toISOString(), client_name: "Client", country: "US", is_funded: true, pricing_type: "fixed", hourly_rate: null, max_hours: null, has_plan: false, awaiting_decision: false, declined: false, ...over });
const conn = (over: Partial<Connection>): Connection => ({ id: "c", kind: "task", state: "completed", task_id: "t", title: "T", category: "Design", price: 10, pricing_type: "fixed", hourly_rate: null, max_hours: null, deadline: null, at: "2026-12-01T00:00:00Z", review_due: null, side: "worker", other_id: null, other_name: "A", other_country: "US", client_country: "US", worker_country: "IN", ...over });
const payout = (over: Partial<WithdrawalRow>): WithdrawalRow => ({ id: "p", amount: 25, currency: "usd", status: "pending", requested_at: "2026-12-01T00:00:00Z", completed_at: null, whop_transfer_id: null, whop_payout_id: null, wallet_restored_at: null, reconciliation_required: false, reversed_at: null, ...over });

describe("globe positions", () => {
  it("converts a place to the sphere and back", () => {
    const [lat, lng] = vecToLatLng(latLngToVec(22.8, 79.5));
    expect(lat).toBeCloseTo(22.8, 4); expect(lng).toBeCloseTo(79.5, 4);
  });
  it("keeps a marker in the same illustrative spot and apart from another record in the same country", () => {
    expect(markerLatLng("IN", "task-1")).toEqual(markerLatLng("IN", "task-1"));
    expect(markerLatLng("IN", "task-1")).not.toEqual(markerLatLng("IN", "task-2"));
    const [lat, lng] = markerLatLng("SG", "worker-9")!;
    expect(Math.abs(lat - 1.36)).toBeLessThan(0.5); expect(Math.abs(lng - 103.82)).toBeLessThan(0.5);
  });
  it("has no marker without a known country", () => { expect(markerLatLng(null, "x")).toBeNull(); expect(countryCode("zz")).toBeNull(); expect(countryCode(" in ")).toBe("IN"); });
});

describe("connection arcs", () => {
  it("never draws a zero-length line for a domestic connection", () => {
    const spot = latLngToVec(22.8, 79.5), arc = arcPoints(spot, spot);
    expect(angleBetween(arc[0], arc[arc.length - 1])).toBeLessThan(0.000001);
    expect(Math.max(...arc.map(p => Math.hypot(...p)))).toBeGreaterThan(1.02);
  });
  it("stays above the surface between opposite sides of the Earth", () => {
    const arc = arcPoints(latLngToVec(40, -100), latLngToVec(-40, 80));
    expect(arc.every(p => Math.hypot(...p) >= 0.999 && p.every(Number.isFinite))).toBe(true);
    expect(Math.hypot(...arc[24])).toBeGreaterThan(1.15);
  });
});

describe("task filters", () => {
  const tasks = [task({ id: "a", country: "IN" }), task({ id: "b", country: "US", pricing_type: "hourly" }), task({ id: "c", country: null, awaiting_decision: true })];
  const band = () => true;
  it("splits domestic and international by the worker's own country", () => {
    expect(filterGlobeTasks(tasks, { ...EMPTY_FILTERS, scope: "domestic" }, "IN", band).map(t => t.id)).toEqual(["a"]);
    expect(filterGlobeTasks(tasks, { ...EMPTY_FILTERS, scope: "international" }, "IN", band).map(t => t.id)).toEqual(["b"]);
  });
  it("keeps tasks without a country reachable when no place filter is set", () => { expect(filterGlobeTasks(tasks, EMPTY_FILTERS, null, band)).toHaveLength(3); });
  it("filters by type and by my interested tasks", () => {
    expect(filterGlobeTasks(tasks, { ...EMPTY_FILTERS, type: "hourly" }, null, band).map(t => t.id)).toEqual(["b"]);
    expect(filterGlobeTasks(tasks, { ...EMPTY_FILTERS, mine: true }, null, band).map(t => t.id)).toEqual(["c"]);
  });
});

describe("history figures", () => {
  it("counts only finished work, split into domestic and international", () => {
    const s = historyStats([conn({}), conn({ id: "2", client_country: "IN", other_country: "IN" }), conn({ id: "3", state: "active" })]);
    expect(s).toMatchObject({ completed: 2, active: 1, total: 3, domestic: 1, international: 1, countries: 2, repeat: 1 });
  });
});

describe("connection line controls", () => {
  const connections = [conn({ id: "a", other_id: "alice", state: "active" }), conn({ id: "b", other_id: "bob" }), conn({ id: "c", other_id: "alice" })];
  it("shows all lines when no filters are set", () => {
    expect(filterConnectionLines(connections, { hiddenStates: [] })).toEqual(connections);
  });
  it("hides selected statuses without mutating the history", () => {
    expect(filterConnectionLines(connections, { hiddenStates: ["completed"] }).map(c => c.id)).toEqual(["a"]);
    expect(connections).toHaveLength(3);
  });
  it("marks projects opened from Connecting without changing the task id", () => {
    expect(connectingProjectHref("project-1")).toBe("/dashboard?task=project-1&fromConnecting=1");
  });
});

describe("withdrawal tracking", () => {
  it("only reports a completed payout when the record says so", () => {
    expect(withdrawalView(payout({ status: "processing", whop_transfer_id: "t", whop_payout_id: "p" })).steps.at(-1)!.done).toBe(false);
    const done = withdrawalView(payout({ status: "completed", whop_transfer_id: "t", whop_payout_id: "p" }));
    expect(done.message).toBe("Your payout has been completed."); expect(done.steps.every(s => s.done)).toBe(true);
  });
  it("shows a late reversal instead of the earlier completed state", () => {
    const v = withdrawalView(payout({ status: "reversal_pending", whop_transfer_id: "t", whop_payout_id: "p", reversed_at: "2026-12-02T00:00:00Z" }));
    expect(v.message).toBe("Your returned funds are being reconciled."); expect(v.steps.at(-1)!.done).toBe(false);
  });
  it("says the balance is restored only once the wallet was credited back", () => {
    expect(withdrawalView(payout({ status: "failed" })).message).not.toMatch(/restored/);
    const v = withdrawalView(payout({ status: "recovered", wallet_restored_at: "2026-12-02T00:00:00Z", whop_transfer_id: "t" }));
    expect(v.message).toBe("Your balance has been restored to your wallet."); expect(v.steps[1].done).toBe(false);
  });
  it("holds an unclear outcome as under review", () => {
    expect(withdrawalView(payout({ status: "manual_review" })).tone).toBe("review");
    expect(withdrawalView(payout({ status: "processing", reconciliation_required: true })).message).toBe("We are verifying your withdrawal status.");
  });
});
