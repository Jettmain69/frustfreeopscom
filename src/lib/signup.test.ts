import { describe, expect, it } from "vitest";
import { addSkill, signupBasicsSchema, signupConsentSchema, signupCountry, signupPreferences, statesForCountry, COUNTRIES } from "./signup";

const basic = { name: "Alex", email: "alex@example.com", password: "example-password", role: "client", country: "IN", state: "Karnataka" };
describe("required signup consent", () => {
  it.each(["client", "worker"])("requires explicit acceptance for %s, including skipped preferences", (role) => {
    expect(signupBasicsSchema.safeParse({ ...basic, role }).success).toBe(true);
    expect(signupConsentSchema.safeParse(false).success).toBe(false);
    expect(signupConsentSchema.safeParse(undefined).success).toBe(false);
    expect(signupConsentSchema.safeParse("true").success).toBe(false);
    expect(signupConsentSchema.safeParse(true).success).toBe(true);
  });
});
describe("signup rules", () => {
  it.each(["name", "email", "password", "role", "country", "state"])("requires %s before continuing", (field) => {
    expect(signupBasicsSchema.safeParse({ ...basic, [field]: "" }).success).toBe(false);
  });
  it.each(["client", "worker"] as const)("allows %s signup without preferences", (role) => {
    expect(signupBasicsSchema.safeParse({ ...basic, role }).success).toBe(true);
    expect(signupPreferences(role, [], [], "")).toEqual({ work_categories: [], skills: [], other_tasks: null });
  });
  it("preserves multiple client categories without worker fields", () => {
    expect(signupPreferences("client", ["Data Entry", "Translation"], ["Excel"], "Calls")).toEqual({ work_categories: ["Data Entry", "Translation"], skills: [], other_tasks: null });
  });
  it("preserves worker categories, multiple skills and other tasks", () => {
    expect(signupPreferences("worker", ["Design"], ["Figma", "Excel"], "  Scheduling  ")).toEqual({ work_categories: ["Design"], skills: ["Figma", "Excel"], other_tasks: "Scheduling" });
  });
  it("skips all optional answers", () => {
    expect(signupPreferences("worker", ["Design"], ["Excel"], "Scheduling", true)).toEqual({ work_categories: [], skills: [], other_tasks: null });
  });
  it("adds multiple typed skills, ignoring empty and duplicate skills", () => {
    const skills = addSkill(addSkill([], " Excel "), "Writing");
    expect(skills).toEqual(["Excel", "Writing"]);
    expect(addSkill(skills, "excel")).toEqual(skills);
    expect(addSkill(skills, " ")).toEqual(skills);
  });
});describe("signup country", () => {
  it.each(["client", "worker"])("requires a recognised country for %s", (role) => {
    for (const country of ["", "ZZ", "India", "in"]) {
      expect(signupBasicsSchema.safeParse({ ...basic, role, country }).success).toBe(false);
      expect(signupCountry(country)).toBeNull();
    }
    expect(signupBasicsSchema.safeParse({ ...basic, role, country: "IN" }).success).toBe(true);
    expect(signupCountry("IN")).toBe("IN");
  });
  it("keeps a chosen country code and treats no choice as unset", () => {
    expect(signupCountry("FR")).toBe("FR");
    expect(signupCountry("")).toBeNull();
  });
});

describe("one account per email", () => {
  it("warns when the email already has an account", async () => {
    const { isDuplicateSignup } = await import("./signup");
    expect(isDuplicateSignup(null, [])).toBe(true);
    expect(isDuplicateSignup("User already registered", null)).toBe(true);
  });
  it("stays quiet for a new email or an unrelated error", async () => {
    const { isDuplicateSignup } = await import("./signup");
    expect(isDuplicateSignup(null, [{ id: "1" }])).toBe(false);
    expect(isDuplicateSignup(null, undefined)).toBe(false);
    expect(isDuplicateSignup("Password should be at least 6 characters", null)).toBe(false);
  });
});


describe("registration state", () => {
  it.each(["client", "worker"])("requires a state belonging to the selected country for %s", (role) => {
    for (const state of [undefined, null, "", "California", "Not a state"]) {
      expect(signupBasicsSchema.safeParse({ ...basic, role, state }).success).toBe(false);
    }
    expect(signupBasicsSchema.safeParse({ ...basic, role, state: "Karnataka" }).success).toBe(true);
    expect(signupBasicsSchema.safeParse({ ...basic, role, country: "US", state: "California" }).success).toBe(true);
    expect(signupBasicsSchema.safeParse({ ...basic, role, country: "US" }).success).toBe(false);
  });
  it("offers unique state or region choices for every registration country", () => {
    for (const { code } of COUNTRIES) {
      const states = statesForCountry(code);
      expect(states.length).toBeGreaterThan(0);
      expect(new Set(states).size).toBe(states.length);
    }
    expect(statesForCountry("")).toEqual([]);
  });
});

it("allows District of Columbia as a United States registration region", () => {
  expect(statesForCountry("US")).toContain("District of Columbia");
  expect(signupBasicsSchema.safeParse({ ...basic, country: "US", state: "District of Columbia" }).success).toBe(true);
});
