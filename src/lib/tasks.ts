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

export const taskFormSchema = z.object({
  title: z.string().trim().min(1, "Enter a task title.").max(140, "Keep the title under 140 characters."),
  description: z.string().trim().min(1, "Enter a task description.").max(5000, "Keep the description under 5,000 characters."),
  category: z.enum(TASK_CATEGORIES, { required_error: "Choose a category." }),
  price: z
    .string()
    .trim()
    .min(1, "Enter a fixed price.")
    .refine((value) => Number.isFinite(Number(value)) && Number(value) > 0, "Enter a price greater than zero.")
    .transform(Number),
  deadline: z.string().min(1, "Choose a deadline."),
});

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
