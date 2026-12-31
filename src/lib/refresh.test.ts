import { describe, expect, it } from "vitest";
import { APP_WIDE_REFRESH_MS, FALLBACK_REFRESH_MS, LIVE_CATCH_UP_MS, PRESENCE_TOUCH_MS, QUICK_REFRESH_MS, REMINDER_SYNC_MS, SHARED_RING_SPREAD_MS, reminderSyncDue, ringDelay } from "./refresh";
import { ACTIVE_NOW_MINUTES } from "./presence";

describe("background refresh pacing", () => {
  it("answers a member's own ring at once and spreads a ring sent to everyone", () => {
    expect(ringDelay(false, () => 0.99)).toBe(120);
    expect(ringDelay(true, () => 0)).toBe(120);
    expect(ringDelay(true, () => 0.5)).toBe(120 + SHARED_RING_SPREAD_MS / 2);
    expect(ringDelay(true, () => 0.999)).toBeLessThan(120 + SHARED_RING_SPREAD_MS);
  });

  it("regenerates reminders on first load and then only after the pause", () => {
    expect(reminderSyncDue(undefined, 1_000)).toBe(true);
    expect(reminderSyncDue(1_000, 1_000 + REMINDER_SYNC_MS - 1)).toBe(false);
    expect(reminderSyncDue(1_000, 1_000 + REMINDER_SYNC_MS)).toBe(true);
  });

  it("keeps a member with the app open shown as active", () => {
    // last active has its own timer; it must tick at least twice inside the "Active now" window.
    expect(PRESENCE_TOUCH_MS * 2).toBeLessThanOrEqual(ACTIVE_NOW_MINUTES * 60_000);
  });

  it("keeps the workers' Home board on a one-minute check while the idle safety nets are slow", () => {
    expect(QUICK_REFRESH_MS).toBe(60_000);
    expect(LIVE_CATCH_UP_MS).toBe(60_000);
    expect(Math.min(FALLBACK_REFRESH_MS, APP_WIDE_REFRESH_MS)).toBeGreaterThanOrEqual(5 * 60_000);
  });
});
