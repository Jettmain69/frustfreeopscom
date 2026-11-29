import { describe, expect, it } from "vitest";
import { attemptedAverage, clientOnboardingStep } from "./reputation";

describe("attemptedAverage", () => {
  it("includes ratings on incomplete and abandoned tasks", () => {
    expect(attemptedAverage([{ status: "approved", score: 5 }, { status: "released", score: 2 }, { status: "locked", score: null }])).toBe(3.5);
  });
  it("is null with no ratings", () => expect(attemptedAverage([{ status: "approved", score: null }])).toBeNull());
});

describe("clientOnboardingStep", () => {
  it("requires verification before profile setup", () => expect(clientOnboardingStep({ identity_verification_status: "pending_review", business_name: "Acme", typical_needs: "x" })).toBe("verify"));
  it("requires profile setup after verification", () => expect(clientOnboardingStep({ identity_verification_status: "verified", business_name: null, typical_needs: null })).toBe("profile"));
  it("unlocks posting when both are done", () => expect(clientOnboardingStep({ identity_verification_status: "verified", business_name: "Acme", typical_needs: "Data entry" })).toBe("done"));
});
