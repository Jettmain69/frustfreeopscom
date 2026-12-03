import { describe, expect, it } from "vitest";
import { deadlineToIso, isUrgentDeadline, isUrgentTask, taskFormSchema } from "./tasks";

const posted = new Date("2026-12-03T10:00:00Z").getTime();
const hours = (n: number) => new Date(posted + n * 3_600_000).toISOString();

describe("Dashtask/Urgent tag", () => {
  it("tags a deadline under 24 hours from posting", () => {
    expect(isUrgentDeadline(hours(6), posted)).toBe(true);
    expect(isUrgentDeadline(hours(23.9), posted)).toBe(true);
  });

  it("does not tag a deadline 24 hours or more away, or no deadline", () => {
    expect(isUrgentDeadline(hours(24), posted)).toBe(false);
    expect(isUrgentDeadline(hours(72), posted)).toBe(false);
    expect(isUrgentDeadline(null, posted)).toBe(false);
  });

  it("keeps a task urgent when the client tagged it, whatever the deadline", () => {
    expect(isUrgentTask({ urgent: true, deadline: hours(240), created_at: new Date(posted).toISOString() })).toBe(true);
    expect(isUrgentTask({ urgent: false, deadline: hours(240), created_at: new Date(posted).toISOString() })).toBe(false);
    expect(isUrgentTask({ urgent: false, deadline: hours(5), created_at: new Date(posted).toISOString() })).toBe(true);
  });

  it("reads date-and-time and date-only deadlines, and rejects nonsense", () => {
    expect(deadlineToIso("2026-12-04T15:30")).toBe(new Date("2026-12-04T15:30").toISOString());
    expect(deadlineToIso("2026-12-04")).toBe(new Date("2026-12-04T12:00:00").toISOString());
    expect(deadlineToIso("soon")).toBeNull();
  });

  it("carries the client's manual tag through the task form", () => {
    const base = { title: "Fix a bug", description: "Today", category: "Other", fixed_price: "40", deadline: "2026-12-10T09:00" };
    expect(taskFormSchema.parse(base).urgent).toBe(false);
    expect(taskFormSchema.parse({ ...base, urgent: true }).urgent).toBe(true);
  });
});
