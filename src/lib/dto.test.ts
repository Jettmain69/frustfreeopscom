import { describe, expect, it } from "vitest";
import { dtoFormError } from "./dto";

const ok = { email: "a@b.co", countryCode: "+91", phone: "98765 43210", intro: "I am a designer from Pune with a small portfolio.", canWorkOn: "Logos and social posts", experience: "Two years of freelance work" };

describe("DTO waitlist form", () => {
  it("accepts a complete entry", () => expect(dtoFormError(ok)).toBe(""));
  it("needs an email, a country code and a phone number", () => {
    expect(dtoFormError({ ...ok, email: "nope" })).not.toBe("");
    expect(dtoFormError({ ...ok, countryCode: "91" })).not.toBe("");
    expect(dtoFormError({ ...ok, phone: "abc" })).not.toBe("");
  });
  it("needs the introduction, what they can work on and their experience", () => {
    expect(dtoFormError({ ...ok, intro: "hi" })).not.toBe("");
    expect(dtoFormError({ ...ok, canWorkOn: "" })).not.toBe("");
    expect(dtoFormError({ ...ok, experience: "" })).not.toBe("");
  });
});
