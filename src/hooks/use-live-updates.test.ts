import { QueryClient, QueryObserver } from "@tanstack/react-query";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { LIVE_CATCH_UP_MS, SHARED_RING_SPREAD_MS } from "@/lib/refresh";
import { LIVE_EVENT, eventRings, subscribeLiveUpdates } from "./use-live-updates";

type Bell = { ring: (m: { payload: object }) => void; status: (s: string) => void };
const mocks = vi.hoisted(() => ({ bells: {} as Record<string, Bell> }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: {
  channel: (topic: string) => {
    const bell = mocks.bells[topic] = {} as Bell;
    const channel = { on: (_t: string, _f: object, cb: Bell["ring"]) => { bell.ring = cb; return channel; }, subscribe: (cb: Bell["status"]) => { bell.status = cb; return channel; } };
    return channel;
  },
  removeChannel: () => undefined,
} }));

let page: EventTarget & { visibilityState: string }, client: QueryClient, stop: () => void, heard: string[][];
const reads = { "open-task-board": 0, notifications: 0 };
const show = (state: string) => { page.visibilityState = state; page.dispatchEvent(new Event("visibilitychange")); };
beforeEach(async () => {
  vi.useFakeTimers();
  page = Object.assign(new EventTarget(), { visibilityState: "visible" });
  const win = Object.assign(new EventTarget(), { setTimeout: globalThis.setTimeout, clearTimeout: globalThis.clearTimeout, setInterval: globalThis.setInterval, clearInterval: globalThis.clearInterval });
  vi.stubGlobal("document", page); vi.stubGlobal("window", win);
  heard = [];
  win.addEventListener(LIVE_EVENT, e => heard.push(eventRings(e)));
  client = new QueryClient();
  const stops = (Object.keys(reads) as (keyof typeof reads)[]).map(key => new QueryObserver(client, { queryKey: [key], queryFn: async () => ++reads[key] }).subscribe(() => undefined));
  const leave = subscribeLiveUpdates(client, "me");
  stop = () => { leave(); stops.forEach(s => s()); client.clear(); };
  mocks.bells.board.status("SUBSCRIBED"); mocks.bells["user:me"].status("SUBSCRIBED");
  await vi.advanceTimersByTimeAsync(10);
  reads["open-task-board"] = reads.notifications = 0;
});
afterEach(() => { stop(); vi.unstubAllGlobals(); vi.useRealTimers(); });

it("shows a posted, edited or removed task on Home without a manual refresh, once per burst", async () => {
  mocks.bells.board.ring({ payload: { scope: "tasks" } }); mocks.bells.board.ring({ payload: { scope: "tasks" } });
  await vi.advanceTimersByTimeAsync(120 + SHARED_RING_SPREAD_MS);
  expect(reads).toEqual({ "open-task-board": 1, notifications: 0 });
  expect(heard).toEqual([["board:tasks"]]);
});
it("answers a chat message at once and leaves the task board alone", async () => {
  mocks.bells["user:me"].ring({ payload: { scope: "task_messages" } });
  await vi.advanceTimersByTimeAsync(120);
  expect(reads).toEqual({ "open-task-board": 0, notifications: 1 });
});
it("keeps rings for a hidden tab and catches up once when it is opened", async () => {
  show("hidden");
  for (let i = 0; i < 5; i++) { mocks.bells.board.ring({ payload: { scope: "tasks" } }); await vi.advanceTimersByTimeAsync(9_000); }
  expect(reads["open-task-board"]).toBe(0);
  show("visible"); await vi.advanceTimersByTimeAsync(10);
  expect(reads).toEqual({ "open-task-board": 1, notifications: 0 });
});
it("refreshes the whole screen after a longer absence, in case the connection slept", async () => {
  show("hidden"); await vi.advanceTimersByTimeAsync(LIVE_CATCH_UP_MS); show("visible"); await vi.advanceTimersByTimeAsync(10);
  expect(reads).toEqual({ "open-task-board": 1, notifications: 1 });
});
it("checks every minute only while the live connection is down", async () => {
  await vi.advanceTimersByTimeAsync(3 * LIVE_CATCH_UP_MS);
  expect(reads["open-task-board"]).toBe(0);
  mocks.bells.board.status("CHANNEL_ERROR"); await vi.advanceTimersByTimeAsync(2 * LIVE_CATCH_UP_MS);
  expect(reads["open-task-board"]).toBe(2);
  mocks.bells.board.status("SUBSCRIBED"); await vi.advanceTimersByTimeAsync(120 + SHARED_RING_SPREAD_MS);
  expect(reads["open-task-board"]).toBe(3);
  await vi.advanceTimersByTimeAsync(3 * LIVE_CATCH_UP_MS);
  expect(reads["open-task-board"]).toBe(3);
});
