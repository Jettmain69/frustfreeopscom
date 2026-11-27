import { describe, expect, it } from "vitest";
import { TASK_CATEGORIES, filterTasks, taskFormSchema } from "./tasks";

const validTask = {
  title: "Clean up customer records",
  description: "Remove duplicates and standardize the contact fields.",
  category: "Data Entry",
  price: "25.50",
  deadline: "2026-12-15",
};

describe("task posting rules", () => {
  it.each(TASK_CATEGORIES)("accepts the %s category", (category) => {
    expect(taskFormSchema.safeParse({ ...validTask, category }).success).toBe(true);
  });

  it("rejects a category outside the approved dropdown choices", () => {
    expect(taskFormSchema.safeParse({ ...validTask, category: "Marketing" }).success).toBe(false);
  });

  it("requires a fixed price greater than zero and converts it to a number", () => {
    const result = taskFormSchema.safeParse(validTask);
    expect(result.success).toBe(true);
    if (result.success) expect(result.data.price).toBe(25.5);

    for (const price of ["", "0", "-5", "not-a-price"]) {
      expect(taskFormSchema.safeParse({ ...validTask, price }).success).toBe(false);
    }
  });

  it("requires a deadline", () => {
    expect(taskFormSchema.safeParse({ ...validTask, deadline: "" }).success).toBe(false);
  });
});

describe("worker task filters", () => {
  const tasks = [
    { id: "design", category: "Design", price: 40 },
    { id: "research", category: "Research", price: 20 },
    { id: "support", category: "Customer Support", price: 60 },
  ];

  it("filters by the selected category", () => {
    const result = filterTasks(tasks, { category: "Research", minPrice: "", maxPrice: "" });
    expect(result.map((task) => task.id)).toEqual(["research"]);
  });

  it("includes tasks on the minimum and maximum price boundaries", () => {
    const result = filterTasks(tasks, { category: "all", minPrice: "20", maxPrice: "40" });
    expect(result.map((task) => task.id)).toEqual(["design", "research"]);
  });

  it("combines category and price range filters", () => {
    const result = filterTasks(tasks, { category: "Design", minPrice: "50", maxPrice: "100" });
    expect(result).toEqual([]);
  });
});

import { lockDurationHours, formatCountdown } from "./tasks";
describe("lock duration", () => {
  it("gives 2 hours under $20", () => expect(lockDurationHours(19.99)).toBe(2));
  it("gives 24 hours at $20 and above", () => {
    expect(lockDurationHours(20)).toBe(24);
    expect(lockDurationHours(150)).toBe(24);
  });
  it("formats countdown and expiry", () => {
    expect(formatCountdown(2 * 3600 * 1000)).toBe("2:00:00");
    expect(formatCountdown(0)).toBe("Expired");
  });
});
