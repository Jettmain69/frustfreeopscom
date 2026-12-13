import { money } from "./currency";

/** Mirrors post_hourly_task(): rate from $4/hour, at most 24 hours, and rate × maximum hours stays under the fixed-price limit. */
export const HOURLY_MIN_RATE = 4;
export const HOURLY_CAP_LIMIT = 400;
export const HOURLY_MAX_HOURS = 24;

export type HourlyFields = { pricing_type?: string | null; hourly_rate?: number | null; max_hours?: number | null; hours_worked?: number | null };

export const isHourly = (task: HourlyFields | null | undefined): boolean => task?.pricing_type === "hourly";
/** One whole-project milestone; delivery completes it, while client review/payment remain separate. */
export const hourlyProjectProgress = (status: string) => {
  const delivered = ["submitted", "approved", "resolved"].includes(status);
  return { done: delivered ? 1 : 0, total: 1, percent: delivered ? 100 : 0, reviewNeeded: status === "submitted" };
};
const cents = (value: number) => Math.round(value * 100) / 100;
/** What the hours cost before fees. */
export const hourlyAmount = (rate: number, hours: number) => cents(rate * hours);
const twoDecimals = (value: string) => /^\d+(\.\d{1,2})?$/.test(value.trim());

/** Why an hourly offer cannot be posted, or null when it can. */
export const hourlyOfferError = (rate: string, maxHours: string): string | null => {
  if (!twoDecimals(rate) || Number(rate) < HOURLY_MIN_RATE) return `Enter an hourly rate of at least ${money(HOURLY_MIN_RATE)}.`;
  if (!twoDecimals(maxHours) || Number(maxHours) < 0.25) return "Enter the maximum hours (at least 0.25).";
  if (Number(maxHours) > HOURLY_MAX_HOURS) return `The maximum is ${HOURLY_MAX_HOURS} hours for an hourly task.`;
  if (hourlyAmount(Number(rate), Number(maxHours)) >= HOURLY_CAP_LIMIT) return `Hourly rate × maximum hours must stay under ${money(HOURLY_CAP_LIMIT)}.`;
  return null;
};

/** Why reported hours are refused, or null (mirrors report_task_hours()). */
export const reportedHoursError = (hours: string, maxHours: number, rate: number): string | null => {
  if (!twoDecimals(hours) || Number(hours) <= 0) return "Enter the hours you worked, with no more than two decimals.";
  if (Number(hours) > maxHours) return `The client set a maximum of ${formatHours(maxHours)} for this task.`;
  if (hourlyAmount(rate, Number(hours)) < 1) return "The hours are too few to bill.";
  return null;
};

export const formatHours = (hours: number) => `${Number(Number(hours).toFixed(2))} ${Number(hours) === 1 ? "hour" : "hours"}`;
/** "$20.00/hr · up to 10 hours" */
export const hourlyLabel = (task: HourlyFields) => `${money(Number(task.hourly_rate ?? 0))}/hr · up to ${formatHours(Number(task.max_hours ?? 0))}`;

export type TimeEntry = { started_at: string; ended_at: string | null };
/** Seconds on the worker's timer; a running entry counts up to `now`. */
export const trackedSeconds = (entries: TimeEntry[], now: number = Date.now()) =>
  Math.max(0, Math.floor(entries.reduce((sum, e) => sum + ((e.ended_at ? new Date(e.ended_at).getTime() : now) - new Date(e.started_at).getTime()), 0) / 1000));
export const secondsToHours = (seconds: number) => cents(seconds / 3600);
export const formatDuration = (seconds: number) => {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${Math.floor(seconds / 3600)}h ${pad(Math.floor((seconds % 3600) / 60))}m ${pad(seconds % 60)}s`;
};
