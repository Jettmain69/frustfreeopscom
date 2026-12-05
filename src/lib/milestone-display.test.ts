import { describe, expect, it } from "vitest";
import { milestoneDisplayDollars } from "./milestones";

describe("milestone whole-dollar display values", () => {
  it("rounds fractional values to dollars without changing integer values", () => {
    expect(milestoneDisplayDollars(5868)).toBe(59);
    expect(milestoneDisplayDollars(5849)).toBe(58);
    expect(milestoneDisplayDollars(5850)).toBe(59);
    expect(milestoneDisplayDollars(15000)).toBe(150);
    expect(milestoneDisplayDollars(4400)).toBe(44);
    expect(milestoneDisplayDollars(7900)).toBe(79);
  });
});