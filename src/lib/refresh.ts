/**
 * How often open screens re-check the server on their own.
 * Changes arrive at once through the live doorbell (use-live-updates), so these timers are only the safety net
 * for a missed ring. Keep them slow: every signed-in member runs them, so they set the platform's idle load.
 */

/** Safety-net refresh for a screen whose data is covered by a live ring. */
export const FALLBACK_REFRESH_MS = 60_000;
/** Safety-net refresh for checks every signed-in member runs on every screen (notifications, unread counts, last active). */
export const APP_WIDE_REFRESH_MS = 120_000;
/** Time-based reminders are regenerated at most this often per device (the hourly sweep covers closed apps). */
export const REMINDER_SYNC_MS = 5 * 60_000;
/** Rarely changing account state (plan, confirmed payout status). */
export const ACCOUNT_REFRESH_MS = 10 * 60_000;
/** A ring every member receives is answered at a random moment inside this window, so they do not all reload at once. */
export const SHARED_RING_SPREAD_MS = 8_000;
const RING_SETTLE_MS = 120;

/** Delay before a ring refreshes the screen: near-instant for a member's own ring, spread out for a ring sent to everyone. */
export function ringDelay(shared: boolean, random: () => number = Math.random): number {
  return shared ? RING_SETTLE_MS + Math.floor(random() * SHARED_RING_SPREAD_MS) : RING_SETTLE_MS;
}

/** True when this device should regenerate the member's time-based reminders again. */
export function reminderSyncDue(lastSyncedAt: number | undefined, now: number): boolean {
  return lastSyncedAt === undefined || now - lastSyncedAt >= REMINDER_SYNC_MS;
}
