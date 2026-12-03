import { z } from "zod";

export const TASK_CATEGORIES = [
  "Data Entry",
  "Customer Support",
  "Research",
  "Content",
  "Design",
  "Other",
] as const;

export type TaskCategory = (typeof TASK_CATEGORIES)[number];

const optionalBudget = z.string().trim()
  .refine(value => value === "" || (/^\d+(\.\d{1,2})?$/.test(value) && Number(value) > 0), "Enter a positive USD amount with no more than two decimals.")
  .transform(value => (value === "" ? null : Number(value)));

// Clients set one fixed price under $400 (admin approves or rejects it). Empty or $400+ means a scheduled call sets the budget.
export const FIXED_PRICE_LIMIT = 400;
export const taskFormSchema = z.object({
  title: z.string().trim().min(1, "Enter a task title.").max(140, "Keep the title under 140 characters."),
  description: z.string().trim().min(1, "Enter a task description.").max(5000, "Keep the description under 5,000 characters."),
  category: z.enum(TASK_CATEGORIES, { required_error: "Choose a category." }),
  fixed_price: optionalBudget,
  deadline: z.string().min(1, "Choose a deadline."),
  tags: z.array(z.string().trim().min(1).max(60)).max(20).default([]),
  urgent: z.boolean().default(false),
  project_protection: z.boolean().default(false),
}).transform(({ fixed_price, ...rest }) => {
  const fixed = fixed_price !== null && fixed_price < FIXED_PRICE_LIMIT ? fixed_price : null;
  return { ...rest, fixed_price, min_price: fixed, max_price: fixed };
});

/** Shown on tasks that live only in Dashtask. */
export const URGENT_TAG = "Urgent/TaskDash";
/** Mirrors fast_task_window() in the database. */
export const URGENT_WINDOW_MS = 24 * 60 * 60 * 1000;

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
  isPro ? filters : { category: filters.category, minPrice: filters.minPrice, maxPrice: filters.maxPrice };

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

  return tasks.filter((task) => {
    const matchesCategory = filters.category === "all" || task.category === filters.category;
    const matchesMinimum = minPrice === null || task.price >= minPrice;
    const matchesMaximum = maxPrice === null || task.price <= maxPrice;
    const text = `${task.title ?? ""} ${task.description ?? ""} ${task.category} ${(task.tags ?? []).join(" ")}`.toLowerCase();
    const matchesSearch = words.every(word => text.includes(word));
    const matchesDue = dueBy === null || (!!task.deadline && new Date(task.deadline).getTime() <= dueBy);
    return matchesCategory && matchesMinimum && matchesMaximum && matchesSearch && matchesDue;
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
