import { describe, expect, it } from "vitest";
import { TERMS_SECTIONS, WELCOME, needsTermsAcceptance } from "./terms";

describe("terms acceptance", () => {
  it("shows the popup only until the account has an acceptance time", () => {
    expect(needsTermsAcceptance({ terms_accepted_at: null })).toBe(true);
    expect(needsTermsAcceptance({ terms_accepted_at: "2026-12-03T14:30:00Z" })).toBe(false);
    expect(needsTermsAcceptance(null)).toBe(false);
  });
  it("shows the owner's welcome wording", () => {
    expect(WELCOME.title).toBe("Welcome to FrustFreeOps!");
    expect(WELCOME.tagline).toBe("Your next move starts here.");
    expect(WELCOME.paragraphs).toEqual([
      "FrustFreeOps connects clients with skilled independent professionals to get things done efficiently, without the overhead of traditional hiring or long-term commitments.",
      "Whether you're here to outsource a task or find opportunities to showcase your skills, FFO gives you the flexibility to work on your terms.",
      "Explore the platform, discover its possibilities, and get started!",
    ]);
  });
  it("has full terms text to show", () => {
    expect(TERMS_SECTIONS.length).toBeGreaterThan(5);
    expect(TERMS_SECTIONS.every(s => s.title && s.items.length > 0)).toBe(true);
  });
});
