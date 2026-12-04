import type { Tables } from "@/integrations/supabase/types";

type TaskStatus = Tables<"tasks">["status"];

/** Budgets under this amount use the standard pricing-review flow; at or above it (or no budget) a scheduled call sets the price. */
export const SCHEDULED_TIER_THRESHOLD = 400;
export const PROTECTION_RATE = 0.03;

export const HIGH_VALUE_COMING_SOON = "High-value scheduled projects are launching soon. Standard tasks are live now.";
/** True when a budget would send the task into the scheduled flow while that flow is switched off. */
export const highValueBlocked = (maxBudget: number | null | undefined, highValueEnabled: boolean) =>
  !highValueEnabled && pricingTier(maxBudget) === "scheduled";

export const pricingTier = (maxBudget: number | null | undefined): "standard" | "scheduled" =>
  maxBudget !== null && maxBudget !== undefined && maxBudget < SCHEDULED_TIER_THRESHOLD ? "standard" : "scheduled";

const cents = (value: number) => Math.round(value * 100) / 100;

export const protectionFee = (price: number, isProtected: boolean) => (isProtected ? cents(price * PROTECTION_RATE) : 0);

/** What task_cancellation_quote() returns: the server decides every cancellation amount. */
export type CancellationQuote = {
  allowed: boolean; reason?: string; stage?: "unpaid" | "before_assignment" | "after_assignment";
  base?: number; rate?: number; fee?: number; worker_pay?: number; worker_fee?: number; refund?: number; protected?: boolean; platform_fee_refund?: number;
};

/** Mirrors cancellation_fee_rate(): once a worker is assigned the fee is 3%, 4% or 5% by thirds of the time from assignment to the deadline. */
export const cancellationFeeRate = (assignedAt: Date | null, deadline: Date | null, at: Date) => {
  if (!assignedAt || !deadline || deadline <= assignedAt || at >= deadline) return 0.05;
  const passed = (at.getTime() - assignedAt.getTime()) / (deadline.getTime() - assignedAt.getTime());
  return passed < 1 / 3 ? 0.03 : passed < 2 / 3 ? 0.04 : 0.05;
};

export const EDITABLE_STATUSES: TaskStatus[] = ["pending_price_review", "needs_client_revision", "payment_due", "scheduling_open"];
export const canClientEdit = (status: TaskStatus) => EDITABLE_STATUSES.includes(status);
export const LIVE_STATUSES: TaskStatus[] = ["open", "agreement_pending", "locked", "submitted", "approved", "disputed", "resolved"];
export const isLive = (status: TaskStatus) => LIVE_STATUSES.includes(status);
export const LIVE_EDIT_MESSAGE = "This task is already live. Use the task chat to discuss any changes with your worker.";

/** Cancel is offered until the final work is delivered: free before a worker is assigned, with a fee afterwards. */
export const canClientCancel = (task: Pick<Tables<"tasks">, "status" | "paid_at" | "locked_by">) =>
  // A task that is not paid for is not live yet and can be withdrawn at no charge.
  (task.status === "payment_due" && task.paid_at === null && !task.locked_by)
  || (task.paid_at !== null && (task.status === "open" || task.status === "agreement_pending" || task.status === "locked"));

export const localTimeZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";

export const formatInZone = (iso: string, timeZone?: string) =>
  new Intl.DateTimeFormat(undefined, { year: "numeric", month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZone, timeZoneName: "short" }).format(new Date(iso));

/** A meeting link must be a secure https link, as set_call_meeting_link enforces. */
export const isMeetingLink = (value: string) => /^https:\/\/\S+$/i.test(value.trim()) && value.trim().length <= 500;

/** Converts a wall-clock "YYYY-MM-DDTHH:mm" in an IANA timezone to a UTC ISO string. */
export function zonedTimeToIso(local: string, timeZone: string) {
  const [d, t] = local.split("T");
  if (!d || !t) return null;
  const [y, m, day] = d.split("-").map(Number);
  const [h, min] = t.split(":").map(Number);
  if ([y, m, day, h, min].some(n => Number.isNaN(n))) return null;
  const guess = Date.UTC(y, m - 1, day, h, min);
  const offsetAt = (ms: number) => {
    const parts = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }).formatToParts(new Date(ms)).map(p => [p.type, p.value]));
    return Date.UTC(+parts.year, +parts.month - 1, +parts.day, +parts.hour, +parts.minute) - ms;
  };
  let ms = guess - offsetAt(guess);
  ms = guess - offsetAt(ms);
  return new Date(ms).toISOString();
}
