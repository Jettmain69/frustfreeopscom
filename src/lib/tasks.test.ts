import { describe, expect, it } from "vitest";
import { TASK_CATEGORIES, filterTasks, taskFormSchema, approvedPriceInRange } from "./tasks";

const validTask = {
  title: "Clean up customer records",
  description: "Remove duplicates and standardize the contact fields.",
  category: "Data Entry",
  min_price: "20.00",
  max_price: "50.00",
  deadline: "2026-12-15",
};

describe("task posting rules", () => {
  it.each(TASK_CATEGORIES)("accepts the %s category", (category) => {
    expect(taskFormSchema.safeParse({ ...validTask, category }).success).toBe(true);
  });

  it("rejects a category outside the approved dropdown choices", () => {
    expect(taskFormSchema.safeParse({ ...validTask, category: "Marketing" }).success).toBe(false);
  });

  it("requires minimum price strictly below maximum price", () => {
    expect(taskFormSchema.safeParse(validTask).success).toBe(true);
    expect(taskFormSchema.safeParse({ ...validTask, min_price: "50", max_price: "50" }).success).toBe(false);
    expect(taskFormSchema.safeParse({ ...validTask, min_price: "60", max_price: "50" }).success).toBe(false);
  });
  it("requires both positive USD amounts in cents", () => {
    for (const field of ["min_price", "max_price"]) for (const value of ["", "0", "-5", "abc", "1.001"]) {
      expect(taskFormSchema.safeParse({ ...validTask, [field]: value }).success).toBe(false);
    }
    const result = taskFormSchema.parse(validTask);
    expect(result.min_price).toBe(20);
    expect(result.max_price).toBe(50);
  });
  it("allows approved prices only inside the inclusive range", () => {
    expect(approvedPriceInRange(20,20,50)).toBe(true);
    expect(approvedPriceInRange(50,20,50)).toBe(true);
    for (const price of [19.99,50.01,25.001,NaN,Infinity]) expect(approvedPriceInRange(price,20,50)).toBe(false);
  });

  it("requires a deadline", () => {
    expect(taskFormSchema.safeParse({ ...validTask, deadline: "" }).success).toBe(false);
  });
  it("keeps premium placement explicit and requires its $700 minimum", () => {
    expect(taskFormSchema.parse({ ...validTask, min_price: '700', max_price: '900' }).premium).toBe(false);
    expect(taskFormSchema.safeParse({ ...validTask, premium: true }).success).toBe(false);
    expect(taskFormSchema.parse({ ...validTask, min_price: '700', max_price: '900', premium: true, tags: ['Excel'] }).tags).toEqual(['Excel']);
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
