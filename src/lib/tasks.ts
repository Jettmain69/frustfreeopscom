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
  project_protection: z.boolean().default(false),
}).transform(({ fixed_price, ...rest }) => {
  const fixed = fixed_price !== null && fixed_price < FIXED_PRICE_LIMIT ? fixed_price : null;
  return { ...rest, fixed_price, min_price: fixed, max_price: fixed };
});

export const approvedPriceInRange = (price: number, min: number, max: number) => Number.isFinite(price) && price >= min && price <= max && Math.abs(price * 100 - Math.round(price * 100)) < 1e-8;

export type TaskFilterValues = {
  category: "all" | TaskCategory;
  minPrice: string;
  maxPrice: string;
};

type FilterableTask = {
  category: string;
  price: number;
};

const optionalFilterNumber = (value: string) => {
  if (!value.trim()) return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
};

export const filterTasks = <T extends FilterableTask>(tasks: T[], filters: TaskFilterValues): T[] => {
  const minPrice = optionalFilterNumber(filters.minPrice);
  const maxPrice = optionalFilterNumber(filters.maxPrice);

  return tasks.filter((task) => {
    const matchesCategory = filters.category === "all" || task.category === filters.category;
    const matchesMinimum = minPrice === null || task.price >= minPrice;
    const matchesMaximum = maxPrice === null || task.price <= maxPrice;
    return matchesCategory && matchesMinimum && matchesMaximum;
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
