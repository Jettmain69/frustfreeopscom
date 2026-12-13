import { describe, expect, it } from "vitest";
import { APP_WIDE_REFRESH_MS, FALLBACK_REFRESH_MS, REMINDER_SYNC_MS, SHARED_RING_SPREAD_MS, reminderSyncDue, ringDelay } from "./refresh";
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
    // last active is refreshed on the app-wide timer; it must tick at least twice inside the "Active now" window.
    expect(APP_WIDE_REFRESH_MS * 2).toBeLessThanOrEqual(ACTIVE_NOW_MINUTES * 60_000);
    expect(FALLBACK_REFRESH_MS).toBeGreaterThanOrEqual(60_000);
  });
});
