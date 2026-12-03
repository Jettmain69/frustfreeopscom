import { describe, expect, it } from "vitest";
import { TERMS_SECTIONS, needsTermsAcceptance, welcomeMessageFor } from "./terms";

describe("terms acceptance", () => {
  it("shows the popup only until the account has an acceptance time", () => {
    expect(needsTermsAcceptance({ terms_accepted_at: null })).toBe(true);
    expect(needsTermsAcceptance({ terms_accepted_at: "2026-12-03T14:30:00Z" })).toBe(false);
    expect(needsTermsAcceptance(null)).toBe(false);
  });
  it("welcomes clients and workers with their own message", () => {
    expect(welcomeMessageFor("client")).toBe("Welcome to FFO — save on monthly retainers, no job security to provide to anyone, just get your tasks done by outsourcing to freelancers in time. Please explore the platform to get familiar.");
    expect(welcomeMessageFor("worker")).toBe("Welcome to FFO — freedom to work from anywhere, anytime, and earn with no monthly job stress.");
  });
  it("has full terms text to show", () => {
    expect(TERMS_SECTIONS.length).toBeGreaterThan(5);
    expect(TERMS_SECTIONS.every(s => s.title && s.items.length > 0)).toBe(true);
  });
});
