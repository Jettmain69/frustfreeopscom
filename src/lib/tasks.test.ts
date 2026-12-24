import { describe, expect, it } from "vitest";
import { TASK_CATEGORIES, filterTasks, taskFormSchema, approvedPriceInRange, isOverdueTask, isUnreadOverdueTask, overdueTag, countPostedAfter, splitWorkerTasks, postExpiresAt, formatPostCountdown } from "./tasks";

const validTask = {
  title: "Clean up customer records",
  description: "Remove duplicates and standardize the contact fields.",
  category: "Data Entry",
  fixed_price: "50.00",
  deadline: "2026-12-15",
};

describe("task posting rules", () => {
  it('clears viewed overdue counts without removing the task from its section', () => {
    const task = { status: 'locked', lock_expires_at: '2026-12-13T08:00:00Z' };
    const now = Date.parse('2026-12-13T10:00:00Z');
    expect(isUnreadOverdueTask(task, now)).toBe(true);
    const read = { ...task, client_overdue_read_at: '2026-12-13T09:00:00Z' };
    expect(isUnreadOverdueTask(read, now)).toBe(false);
    expect(isOverdueTask(read, now)).toBe(true);
    expect(isUnreadOverdueTask({ ...read, lock_expires_at: '2026-12-13T09:30:00Z' }, now)).toBe(true);
    expect(isUnreadOverdueTask({ ...task, status: 'submitted' }, now)).toBe(false);
    expect(isUnreadOverdueTask({ status: 'taken_down', expired_at: task.lock_expires_at, client_overdue_read_at: read.client_overdue_read_at }, now)).toBe(false);
  });
  it("expires hourly posts at the earlier pickup window or delivery deadline", () => {
    expect(postExpiresAt({pricing_type:"hourly",created_at:"2026-12-13T10:00:00Z",deadline:"2026-12-13T12:00:00Z"})).toBe("2026-12-13T12:00:00.000Z");
    expect(postExpiresAt({ pricing_type: "hourly", created_at: "2026-12-13T10:00:00Z", deadline: "2026-12-25T10:00:00Z" })).toBe("2026-12-14T10:00:00.000Z");
  });
  it("keeps fixed Dashtask expiry at the client's deadline and reaches zero only at expiry", () => {
    expect(postExpiresAt({ pricing_type: "fixed", urgent: true, deadline: "2026-12-13T11:00:00Z" })).toBe("2026-12-13T11:00:00Z");
    expect(formatPostCountdown(1)).toBe("00:00:01");
    expect(formatPostCountdown(0)).toBe("00:00:00");
    expect(formatPostCountdown(-1000)).toBe("00:00:00");
  });
  it("requires a fixed price of at least $5", () => {
    expect(taskFormSchema.safeParse({ ...validTask, fixed_price: "5" }).success).toBe(true);
    const low = taskFormSchema.safeParse({ ...validTask, fixed_price: "4.99" });
    expect(low.success).toBe(false);
    if (!low.success) expect(low.error.issues[0].message).toMatch(/at least \$5/);
  });

  it.each(TASK_CATEGORIES)("accepts the %s category", (category) => {
    expect(taskFormSchema.safeParse({ ...validTask, category }).success).toBe(true);
  });

  it("rejects a category outside the approved dropdown choices", () => {
    expect(taskFormSchema.safeParse({ ...validTask, category: "Marketing" }).success).toBe(false);
  });

  it("stores a fixed price under $400 as the task's exact price", () => {
    const result = taskFormSchema.parse({ ...validTask, fixed_price: "399" });
    expect(result.min_price).toBe(399);
    expect(result.max_price).toBe(399);
  });
  it("retains larger fixed prices without turning them into unpriced tasks", () => {
    expect(taskFormSchema.parse({ ...validTask, fixed_price: "40000" }).max_price).toBe(40000);
    expect(taskFormSchema.parse({ ...validTask, fixed_price: "" }).max_price).toBeNull();
  });
  it("rejects non-positive or sub-cent prices", () => {
    for (const value of ["0", "-5", "abc", "1.001"]) expect(taskFormSchema.safeParse({ ...validTask, fixed_price: value }).success).toBe(false);
  });
  it("allows approved prices only inside the inclusive range", () => {
    expect(approvedPriceInRange(20,20,50)).toBe(true);
    expect(approvedPriceInRange(50,20,50)).toBe(true);
    for (const price of [19.99,50.01,25.001,NaN,Infinity]) expect(approvedPriceInRange(price,20,50)).toBe(false);
  });

  it("requires a deadline", () => {
    expect(taskFormSchema.safeParse({ ...validTask, deadline: "" }).success).toBe(false);
  });
  it("accepts ordinary task budgets without a premium minimum and retains optional tags", () => {
    expect(taskFormSchema.safeParse({ ...validTask, fixed_price: '5' }).success).toBe(true);
    expect(taskFormSchema.parse({ ...validTask, tags: ['Excel'] }).tags).toEqual(['Excel']);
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

import { sortTasks, workerFilters } from "./tasks";
describe("Pro worker filters and sorting", () => {
  const now = new Date("2026-12-01T00:00:00Z").getTime();
  const list = [
    { id: "a", category: "Design", price: 30, title: "Logo refresh", description: "", tags: ["figma"], deadline: "2026-12-02T00:00:00Z", created_at: "2026-11-01T00:00:00Z" },
    { id: "b", category: "Research", price: 90, title: "Market study", description: "competitor pricing", tags: [], deadline: "2026-12-20T00:00:00Z", created_at: "2026-11-20T00:00:00Z" },
    { id: "c", category: "Content", price: 10, title: "Blog post", description: "", tags: [], deadline: null, created_at: "2026-11-10T00:00:00Z" },
  ];
  const base = { category: "all" as const, minPrice: "", maxPrice: "" };
  it("searches titles, descriptions and tags", () => {
    expect(filterTasks(list, { ...base, search: "FIGMA" }, now).map(t => t.id)).toEqual(["a"]);
    expect(filterTasks(list, { ...base, search: "pricing study" }, now).map(t => t.id)).toEqual(["b"]);
  });
  it("keeps only tasks due within the chosen number of days", () => {
    expect(filterTasks(list, { ...base, dueWithinDays: "3" }, now).map(t => t.id)).toEqual(["a"]);
  });
  it("sorts by pay, newest and soonest deadline with no-deadline tasks last", () => {
    expect(sortTasks(list, "price_high").map(t => t.id)).toEqual(["b", "a", "c"]);
    expect(sortTasks(list, "price_low").map(t => t.id)).toEqual(["c", "a", "b"]);
    expect(sortTasks(list, "newest").map(t => t.id)).toEqual(["b", "c", "a"]);
    expect(sortTasks(list, "deadline").map(t => t.id)).toEqual(["a", "b", "c"]);
    expect(sortTasks(list, "default")).toBe(list);
  });
  it("ignores the Pro-only filters for Free workers", () => {
    const filters = { ...base, search: "figma", dueWithinDays: "3" as const };
    expect(filterTasks(list, workerFilters(filters, false), now)).toHaveLength(3);
    expect(filterTasks(list, workerFilters(filters, true), now)).toHaveLength(1);
  });
});

describe("work timer and review window", () => {
  it("counts down to the task deadline when it comes before the lock window", async () => {
    const { workTimerEnd, autoApproveAt } = await import("./tasks");
    // Deadline in 1 hour, lock window of 24 hours: the timer shows the hour.
    expect(workTimerEnd("2026-12-07T10:00:00Z", "2026-12-06T11:00:00Z")).toBe("2026-12-06T11:00:00Z");
    expect(workTimerEnd("2026-12-06T12:00:00Z", "2026-12-10T10:00:00Z")).toBe("2026-12-06T12:00:00Z");
    expect(workTimerEnd("2026-12-06T12:00:00Z", null)).toBe("2026-12-06T12:00:00Z");
    // Sent back for changes after the deadline passed: the timer follows the new time allowed, not the old deadline.
    expect(workTimerEnd("2026-12-07T10:00:00Z", "2026-12-06T09:00:00Z", true)).toBe("2026-12-07T10:00:00Z");
    expect(autoApproveAt("2026-12-06T10:00:00Z").toISOString()).toBe("2026-12-07T10:00:00.000Z");
  });
});

describe("posting without a category", () => {
  it('says "Choose a category" instead of a technical message', () => {
    const result = taskFormSchema.safeParse({ ...validTask, category: "" });
    expect(result.success).toBe(false);
    if (!result.success) expect(result.error.issues[0].message).toBe("Choose a category");
  });
});

describe("client My Tasks sections", () => {
  it("puts approved and resolved work under Completed, withdrawn or removed tasks under Closed, and the rest under Ongoing", async () => {
    const { clientTaskGroup } = await import("./tasks");
    expect(["approved", "resolved"].map(clientTaskGroup)).toEqual(["completed", "completed"]);
    expect(["cancelled", "cancelled_fee_charged", "declined", "taken_down"].map(clientTaskGroup)).toEqual(["closed", "closed", "closed", "closed"]);
    expect(["open", "agreement_pending", "locked", "submitted", "disputed", "payment_due"].map(clientTaskGroup)).toEqual(Array(6).fill("ongoing"));
  });
});

describe("expired and overdue tasks", () => {
  const now = new Date("2026-12-09T12:00:00Z").getTime();
  const past = "2026-12-09T11:00:00Z", future = "2026-12-09T13:00:00Z";
  it("marks unfinished work past its time, and never delivered or finished work", () => {
    expect(isOverdueTask({ status: "locked", deadline: past, lock_expires_at: future }, now)).toBe(true);
    expect(isOverdueTask({ status: "locked", deadline: future, lock_expires_at: future }, now)).toBe(false);
    expect(isOverdueTask({ status: "open", deadline: past }, now)).toBe(true);
    expect(isOverdueTask({ status: "open", deadline: null }, now)).toBe(false);
    expect(isOverdueTask({ status: "submitted", deadline: past }, now)).toBe(false);
    expect(isOverdueTask({ status: "approved", deadline: past }, now)).toBe(false);
    expect(isOverdueTask({ status: "cancelled", deadline: past }, now)).toBe(false);
  });
  it("gives work sent back for changes its new work time", () => {
    expect(isOverdueTask({ status: "locked", deadline: past, lock_expires_at: future, revision_note: "Fix the header" }, now)).toBe(false);
  });
  it("names the tag by whether work had started", () => {
    expect(overdueTag({ status: "locked" })).toBe("Overdue");
    expect(overdueTag({ status: "open", deadline: past, created_at: "2026-12-01T12:00:00Z" })).toBe("Expired");
  });
  it("moves a Dashtask post nobody took to Expired with the No show/No picks tag", () => {
    const takenDown = { status: "taken_down", expired_at: past, deadline: past, urgent: true, locked_by: null };
    expect(isOverdueTask(takenDown, now)).toBe(true);
    expect(overdueTag(takenDown)).toBe("No show/No picks");
    expect(overdueTag({ status: "open", deadline: past, urgent: true, locked_by: null })).toBe("No show/No picks");
    expect(isOverdueTask({ status: "taken_down", expired_at: null, deadline: past }, now)).toBe(false);
  });
});

describe("Dashtask number", () => {
  const tasks = [{ created_at: "2026-12-09T10:00:00Z" }, { created_at: "2026-12-09T11:00:00Z" }];
  it("counts only tasks posted after the last one seen", () => {
    expect(countPostedAfter(tasks, null)).toBe(2);
    expect(countPostedAfter(tasks, "2026-12-09T10:00:00Z")).toBe(1);
    expect(countPostedAfter(tasks, "2026-12-09T11:00:00Z")).toBe(0);
  });
});

describe("worker's Ongoing tasks", () => {
  const now = new Date("2026-12-10T12:00:00Z").getTime();
  const working = { id: "a", status: "locked", deadline: "2026-12-12T12:00:00Z", lock_expires_at: "2026-12-12T12:00:00Z" };
  const late = { id: "b", status: "locked", deadline: "2026-12-09T12:00:00Z", lock_expires_at: "2026-12-09T12:00:00Z" };
  const submitted = { id: "c", status: "submitted", deadline: "2026-12-09T12:00:00Z", lock_expires_at: "2026-12-09T12:00:00Z" };
  it("keeps submitted work in Ongoing until the client approves it, even past the deadline", () => {
    const { ongoing, overdue } = splitWorkerTasks([working, late], [submitted], now);
    expect(ongoing.map(t => t.id)).toEqual(["a", "c"]);
    expect(overdue.map(t => t.id)).toEqual(["b"]);
  });
});
