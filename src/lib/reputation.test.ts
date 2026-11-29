import { describe, expect, it } from "vitest";
import { attemptedAverage, clientOnboardingStep } from "./reputation";

describe("attemptedAverage", () => {
  it("includes ratings on incomplete and abandoned tasks", () => {
    expect(attemptedAverage([{ status: "approved", score: 5 }, { status: "released", score: 2 }, { status: "locked", score: null }])).toBe(3.5);
  });
  it("is null with no ratings", () => expect(attemptedAverage([{ status: "approved", score: null }])).toBeNull());
});

describe("clientOnboardingStep", () => {
  it("allows an unverified client with a complete profile", () => expect(clientOnboardingStep({ identity_verification_status: "unverified", business_name: "Acme", typical_needs: "Data entry" })).toBe("done"));
  it("requires profile setup regardless of verification", () => expect(clientOnboardingStep({ identity_verification_status: "verified", business_name: null, typical_needs: null })).toBe("profile"));
  it("unlocks posting when the profile is complete", () => expect(clientOnboardingStep({ identity_verification_status: "verified", business_name: "Acme", typical_needs: "Data entry" })).toBe("done"));
});
