import { expect, it } from "vitest";
import { retryAfterSeconds } from "./auth-wait";

it("reads the wait from the rate-limit message", () => {
  expect(retryAfterSeconds("For security purposes, you can only request this after 43 seconds.")).toBe(43);
  expect(retryAfterSeconds("For security purposes, you can only request this after 1 second.")).toBe(1);
});
it("falls back to 60 seconds when no number is given, and ignores other errors", () => {
  expect(retryAfterSeconds("Email rate limit exceeded")).toBe(60);
  expect(retryAfterSeconds("Invalid email")).toBeNull();
  expect(retryAfterSeconds("")).toBeNull();
});
