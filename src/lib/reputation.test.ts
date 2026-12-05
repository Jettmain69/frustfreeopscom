import { describe, expect, it } from "vitest";
import { attemptedAverage } from "./reputation";

describe("attemptedAverage", () => {
  it("includes ratings on incomplete and abandoned tasks", () => {
    expect(attemptedAverage([{ status: "approved", score: 5 }, { status: "released", score: 2 }, { status: "locked", score: null }])).toBe(3.5);
  });
  it("is null with no ratings", () => expect(attemptedAverage([{ status: "approved", score: null }])).toBeNull());
});
