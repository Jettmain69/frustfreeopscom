import { z } from "zod";

export const TASK_CATEGORIES = [
  "Data Entry",
  "Social Media",
  "Video Editing",
  "Research",
  "Design",
  "Customer Support",
  "Content",
  "Web Development / Software",
  "Other",
] as const;

export type TaskCategory = (typeof TASK_CATEGORIES)[number];

const optionalBudget = z.string().trim()
  .refine(value => value === "" || (/^\d+(\.\d{1,2})?$/.test(value) && Number(value) > 0), "Enter a positive USD amount with no more than two decimals.")
  .transform(value => (value === "" ? null : Number(value)));

// Clients set one fixed price under $400 (admin approves or rejects it). Empty or $400+ means a scheduled call sets the budget.
export const FIXED_PRICE_LIMIT = 400;
/** Lowest fixed price a task can be posted at; mirrors start_task_post() and submit_task_for_pricing(). */
export const FIXED_PRICE_MIN = 5;
export const taskFormSchema = z.object({
  title: z.string().trim().min(1, "Enter a task title.").max(140, "Keep the title under 140 characters."),
  description: z.string().trim().min(1, "Enter a task description.").max(5000, "Keep the description under 5,000 characters."),
  category: z.enum(TASK_CATEGORIES, { errorMap: () => ({ message: "Choose a category" }) }),
  fixed_price: optionalBudget.refine(value => value === null || value >= FIXED_PRICE_MIN, `Enter a fixed price of at least $${FIXED_PRICE_MIN}.`),
  deadline: z.string().min(1, "Choose a deadline."),
  tags: z.array(z.string().trim().min(1).max(60)).max(20).default([]),
  urgent: z.boolean().default(false),
}).transform(({ fixed_price, ...rest }) => {
  const fixed = fixed_price !== null && fixed_price < FIXED_PRICE_LIMIT ? fixed_price : null;
  return { ...rest, fixed_price, min_price: fixed, max_price: fixed };
});

/** Shown only inside the Dashtask section (and on the posting form's tag option), never on other lists. */
export const URGENT_TAG = "Dashtask/Urgent";
/** Mirrors fast_task_window() in the database. */
export const URGENT_WINDOW_MS = 24 * 60 * 60 * 1000;

/** Posting window only; mirrors task_post_expires_at(), not the assigned worker's timer. */
export const postExpiresAt = (task: { pricing_type?: string | null; urgent?: boolean | null; deadline?: string | null; created_at?: string | null }): string | null =>
  task.pricing_type === "hourly" && task.created_at ? new Date(new Date(task.created_at).getTime() + URGENT_WINDOW_MS).toISOString()
  : isUrgentTask(task) ? task.deadline ?? null : null;

export const formatPostCountdown = (remaining: number): string => {
  const seconds = Math.max(0, Math.ceil(remaining / 1000));
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(Math.floor(seconds / 3600))}:${pad(Math.floor(seconds % 3600 / 60))}:${pad(seconds % 60)}`;
};

/** Form value ("2026-12-04" or "2026-12-04T15:30") to an ISO time; a date alone means noon. Null when it is not a date. */
export const deadlineToIso = (value: string): string | null => {
  if (!value) return null;
  const date = new Date(value.includes("T") ? value : `${value}T12:00:00`);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
};

/** ISO time to the value a date-and-time input expects, in the visitor's own time zone. */
export const toDeadlineInput = (iso: string | null | undefined): string => {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

/** A deadline under 24 hours from posting makes a task urgent (mirrors task_is_urgent() in the database). */
export const isUrgentDeadline = (deadline: string | null | undefined, postedAt: number = Date.now()): boolean => {
  if (!deadline) return false;
  const due = new Date(deadline).getTime();
  return Number.isFinite(due) && due - postedAt < URGENT_WINDOW_MS;
};

/** Urgent when the client tagged it, or its deadline was under 24 hours from posting. */
export const isUrgentTask = (task: { urgent?: boolean | null; deadline?: string | null; created_at?: string | null }): boolean =>
  Boolean(task.urgent) || (!!task.created_at && isUrgentDeadline(task.deadline, new Date(task.created_at).getTime()));

export const approvedPriceInRange = (price: number, min: number, max: number) => Number.isFinite(price) && price >= min && price <= max && Math.abs(price * 100 - Math.round(price * 100)) < 1e-8;

export type TaskFilterValues = {
  category: "all" | TaskCategory;
  minPrice: string;
  maxPrice: string;
  /** Extra worker tools. */
  search?: string;
  dueWithinDays?: "any" | "3" | "7";
  /** A PRICE_BANDS key; anything else means every price. */
  priceBand?: string;
  /** Deadline date range picked on the calendar, as local "yyyy-MM-dd" days (both ends included). */
  dueFrom?: string;
  dueTo?: string;
};

/**
 * Price ranges offered in task searches and quotation briefs. A price belongs to exactly one band:
 * each band starts just above `over` and runs up to and including `upTo`. The keys are stored on quote_requests.budget_band.
 * `soon` bands ($400 and up) are not open to anyone yet: they are listed with a Soon tag and cannot be picked.
 */
export const PRICE_BANDS = [
  { key: "5-200", range: "$5 – $200", over: null, upTo: 200, soon: false },
  { key: "201-399", range: "$200 – $399", over: 200, upTo: 399.99, soon: false },
  { key: "400-800", range: "$400 – $800", over: 399.99, upTo: 800, soon: true },
  { key: "800-1200", range: "$800 – $1,200", over: 800, upTo: 1200, soon: true },
  { key: "1200-5000", range: "$1,200 – $5,000", over: 1200, upTo: 5000, soon: true },
  { key: "5000-10000", range: "$5,000 – $10,000", over: 5000, upTo: 10000, soon: true },
  { key: "10000-plus", range: "$10,000+", over: 10000, upTo: null, soon: true },
] as const;
export type PriceBand = (typeof PRICE_BANDS)[number];
export const priceBandByKey = (key: string | null | undefined): PriceBand | undefined => PRICE_BANDS.find(band => band.key === key);
/** A band a member can pick today; `soon` bands and unknown keys are not. */
export const openPriceBand = (key: string | null | undefined): PriceBand | undefined => { const band = priceBandByKey(key); return band && !band.soon ? band : undefined; };
export const priceInBand = (price: number, band: PriceBand): boolean => (band.over === null || price > band.over) && (band.upTo === null || price <= band.upTo);
/** "$200 – $399" */
export const priceBandLabel = (band: PriceBand): string => band.range;

/** Start (or end) of a local "yyyy-MM-dd" day in milliseconds; null when it is not a date. */
const dayEdge = (day: string | undefined, end: boolean): number | null => {
  if (!day || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return null;
  const time = new Date(`${day}T${end ? "23:59:59.999" : "00:00:00"}`).getTime();
  return Number.isNaN(time) ? null : time;
};

type FilterableTask = {
  category: string;
  price: number;
  title?: string;
  description?: string;
  tags?: string[] | null;
  deadline?: string | null;
  created_at?: string;
};

export const TASK_SORTS = [
  { value: "default", label: "Recommended" },
  { value: "newest", label: "Newest first" },
  { value: "price_high", label: "Highest pay" },
  { value: "price_low", label: "Lowest pay" },
  { value: "deadline", label: "Deadline soonest" },
] as const;
export type TaskSort = (typeof TASK_SORTS)[number]["value"];

/** Without full access a worker keeps only category and price filters (see workerHasFullAccess). */
export const workerFilters = (filters: TaskFilterValues, isPro: boolean): TaskFilterValues =>
  isPro ? filters : { category: filters.category, minPrice: filters.minPrice, maxPrice: filters.maxPrice, priceBand: filters.priceBand };

export const sortTasks = <T extends FilterableTask>(tasks: T[], sort: TaskSort): T[] => {
  if (sort === "default") return tasks;
  const time = (value?: string | null) => (value ? new Date(value).getTime() : null);
  return [...tasks].sort((a, b) => {
    if (sort === "price_high") return b.price - a.price;
    if (sort === "price_low") return a.price - b.price;
    if (sort === "newest") return (time(b.created_at) ?? 0) - (time(a.created_at) ?? 0);
    const [da, db] = [time(a.deadline), time(b.deadline)];
    if (da === null || db === null) return da === db ? 0 : da === null ? 1 : -1;
    return da - db;
  });
};

const optionalFilterNumber = (value: string) => {
  if (!value.trim()) return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
};

export const filterTasks = <T extends FilterableTask>(tasks: T[], filters: TaskFilterValues, now: number = Date.now()): T[] => {
  const minPrice = optionalFilterNumber(filters.minPrice);
  const maxPrice = optionalFilterNumber(filters.maxPrice);
  const words = (filters.search ?? "").toLowerCase().split(/\s+/).filter(Boolean);
  const dueBy = filters.dueWithinDays && filters.dueWithinDays !== "any" ? now + Number(filters.dueWithinDays) * 86_400_000 : null;
  const band = openPriceBand(filters.priceBand);
  const [rangeStart, rangeEnd] = [dayEdge(filters.dueFrom, false), dayEdge(filters.dueTo, true)];

  return tasks.filter((task) => {
    const matchesCategory = filters.category === "all" || task.category === filters.category;
    const matchesMinimum = minPrice === null || task.price >= minPrice;
    const matchesMaximum = maxPrice === null || task.price <= maxPrice;
    const text = `${task.title ?? ""} ${task.description ?? ""} ${task.category} ${(task.tags ?? []).join(" ")}`.toLowerCase();
    const matchesSearch = words.every(word => text.includes(word));
    const matchesDue = dueBy === null || (!!task.deadline && new Date(task.deadline).getTime() <= dueBy);
    const matchesBand = !band || priceInBand(task.price, band);
    const due = task.deadline ? new Date(task.deadline).getTime() : null;
    const matchesRange = (rangeStart === null && rangeEnd === null) || (due !== null && (rangeStart === null || due >= rangeStart) && (rangeEnd === null || due <= rangeEnd));
    return matchesCategory && matchesMinimum && matchesMaximum && matchesSearch && matchesDue && matchesBand && matchesRange;
  });
};

/** Lock window: 2 hours for tasks under $20, 24 hours for $20 and above (mirrors the database rule). */
export const lockDurationHours = (price: number) => (price < 20 ? 2 : 24);

export const formatCountdown = (msRemaining: number) => {
  if (msRemaining <= 0) return "Expired";
  const totalSeconds = Math.floor(msRemaining / 1000);
  const h = Math.floor(totalSeconds / 3600);
  const m = Math.floor((totalSeconds % 3600) / 60);
  const s = totalSeconds % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${h}:${pad(m)}:${pad(s)}`;
};

/**
 * The work timer counts down to whichever comes first: the lock window or the task's own deadline.
 * Work the client sent back for changes runs on the new lock window, because the original deadline may already have passed.
 * Mirrors sync_deadline_reminders_for().
 */
export const workTimerEnd = (lockExpiresAt: string | null, deadline: string | null, sentBack = false): string | null => {
  if (!lockExpiresAt) return deadline;
  if (sentBack) return lockExpiresAt;
  if (!deadline) return lockExpiresAt;
  return new Date(deadline).getTime() < new Date(lockExpiresAt).getTime() ? deadline : lockExpiresAt;
};

/** Mirrors review_window(): submitted work the client has not reviewed for this long is approved automatically. */
export const REVIEW_WINDOW_HOURS = 24;
export const autoApproveAt = (submittedAt: string) => new Date(new Date(submittedAt).getTime() + REVIEW_WINDOW_HOURS * 3600_000);

/** Where a client's task sits in My Tasks: finished work is "completed", withdrawn or removed tasks are "closed", everything else is still "ongoing". */
export const clientTaskGroup = (status: string): "ongoing" | "completed" | "closed" =>
  status === "approved" || status === "resolved" ? "completed"
  : ["cancelled", "cancelled_fee_charged", "declined", "taken_down"].includes(status) ? "closed" : "ongoing";

/** Tag on a Dashtask post that reached its deadline without a worker (owner's wording). */
export const NO_PICKS_TAG = "No show/No picks";
type OverdueInput = { status: string; deadline?: string | null; lock_expires_at?: string | null; revision_note?: string | null; expired_at?: string | null; locked_by?: string | null; urgent?: boolean | null; created_at?: string | null };

/**
 * A task whose time has run out without the work being delivered: a Dashtask post taken down at its deadline (expired_at,
 * set by expire_dashtask_posts() in the database), a locked task past its work timer, or any other unfinished task past
 * its deadline. Submitted and disputed work is never overdue (the worker delivered).
 */
export const isOverdueTask = (task: OverdueInput, now: number = Date.now()): boolean => {
  if (task.expired_at) return true;
  if (clientTaskGroup(task.status) !== "ongoing" || task.status === "submitted" || task.status === "disputed") return false;
  const end = task.status === "locked" ? workTimerEnd(task.lock_expires_at ?? null, task.deadline ?? null, Boolean(task.revision_note)) : task.deadline;
  return !!end && new Date(end).getTime() <= now;
};
/** Viewing the section clears its badge, not its task history. A later overdue period is new again. */
export const isUnreadOverdueTask = (task: OverdueInput & { client_overdue_read_at?: string | null }, now: number = Date.now()): boolean => {
  if (!isOverdueTask(task, now)) return false;
  const due = task.expired_at ?? (task.status === 'locked' ? workTimerEnd(task.lock_expires_at ?? null, task.deadline ?? null, Boolean(task.revision_note)) : task.deadline);
  return !task.client_overdue_read_at || (!!due && new Date(due).getTime() > new Date(task.client_overdue_read_at).getTime());
};
/** Tag on an overdue task: work in progress is "Overdue", a Dashtask post nobody took is "No show/No picks", any other unstarted task is "Expired". */
export const overdueTag = (task: OverdueInput): string =>
  task.status === "locked" ? "Overdue" : task.expired_at || (isUrgentTask(task) && !task.locked_by) ? NO_PICKS_TAG : "Expired";

/**
 * Owner's rule: a worker's task stays in Ongoing from the moment it is theirs until the client approves it, so submitted
 * work is ongoing too. Only unsubmitted work whose time ran out moves to Overdue.
 */
export const splitWorkerTasks = <T extends OverdueInput>(locked: T[], submitted: T[], now: number = Date.now()): { ongoing: T[]; overdue: T[] } => ({
  ongoing: [...locked.filter(t => !isOverdueTask(t, now)), ...submitted],
  overdue: locked.filter(t => isOverdueTask(t, now)),
});

/** How many listed tasks were posted after the newest one the member has already seen (the number beside Dashtask). */
export const countPostedAfter = (tasks: { created_at: string }[], seenAt: string | null): number => {
  const seen = seenAt ? new Date(seenAt).getTime() : NaN;
  return Number.isFinite(seen) ? tasks.filter(t => new Date(t.created_at).getTime() > seen).length : tasks.length;
};
