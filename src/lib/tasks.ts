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

export const taskFormSchema = z.object({
  title: z.string().trim().min(1, "Enter a task title.").max(140, "Keep the title under 140 characters."),
  description: z.string().trim().min(1, "Enter a task description.").max(5000, "Keep the description under 5,000 characters."),
  category: z.enum(TASK_CATEGORIES, { required_error: "Choose a category." }),
  min_price: optionalBudget,
  max_price: optionalBudget,
  deadline: z.string().min(1, "Choose a deadline."),
  tags: z.array(z.string().trim().min(1).max(60)).max(20).default([]),
  project_protection: z.boolean().default(false),
}).refine(value => (value.min_price === null) === (value.max_price === null), { message: "Enter both a minimum and maximum price, or leave both empty for a scheduled call.", path: ["max_price"] })
  .refine(value => value.min_price === null || value.max_price === null || value.min_price < value.max_price, { message: "Minimum price must be less than maximum price.", path: ["max_price"] });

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
