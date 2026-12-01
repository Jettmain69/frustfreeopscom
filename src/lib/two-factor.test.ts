import { describe, expect, it } from "vitest";
import { isAuthenticatorCode, isEmailCode, needsSecondStep } from "./two-factor";

describe("2-step sign-in", () => {
  it("asks for the authenticator code only when it is on and not yet passed", () => {
    expect(needsSecondStep("aal1", "aal2")).toBe(true);
    expect(needsSecondStep("aal2", "aal2")).toBe(false);
    expect(needsSecondStep("aal1", "aal1")).toBe(false);
    expect(needsSecondStep(null, null)).toBe(false);
  });
  it("accepts 6-digit authenticator codes and 6 to 8 digit email codes", () => {
    expect(isAuthenticatorCode(" 123456 ")).toBe(true);
    expect(isAuthenticatorCode("12345")).toBe(false);
    expect(isAuthenticatorCode("12345a")).toBe(false);
    expect(isEmailCode("12345678")).toBe(true);
    expect(isEmailCode("123456789")).toBe(false);
  });
});
