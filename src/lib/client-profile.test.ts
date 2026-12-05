import { describe, expect, it } from "vitest";
import { CLIENT_PROFILE_COMPLETE_MESSAGE, CLIENT_PROFILE_FIELDS, clientProfileCompletion, clientProfileError } from "./client-profile";

const full = {
  business_name: "Acme Studio", industry: "Marketing & Advertising",
  business_description: "We run paid social campaigns for small online shops across Europe.",
  typical_needs: "Video editing, ad creatives and weekly reporting spreadsheets.",
};

describe("client profile completion", () => {
  it("weights add up to 100", () => expect(CLIENT_PROFILE_FIELDS.reduce((s, f) => s + f.weight, 0)).toBe(100));
  it("is 0% for an empty profile and 100% for a full one", () => {
    expect(clientProfileCompletion(null).percent).toBe(0);
    expect(clientProfileCompletion({}).percent).toBe(0);
    expect(clientProfileCompletion(full).percent).toBe(100);
  });
  it("moves with each field", () => {
    expect(clientProfileCompletion({ business_name: "Acme Studio" }).percent).toBe(20);
    expect(clientProfileCompletion({ ...full, industry: null }).percent).toBe(80);
    expect(clientProfileCompletion({ ...full, typical_needs: "" }).percent).toBe(70);
  });
  it("does not count random filler as a complete profile", () => {
    const junk = { business_name: "1", industry: "", business_description: "asdf asdf asdf asdf asdf asdf asdf asdf asdf asdf", typical_needs: "xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx" };
    expect(clientProfileCompletion(junk).percent).toBe(0);
    expect(clientProfileCompletion({ ...full, business_description: "ok" }).fields.find(f => f.key === "business_description")?.done).toBe(false);
  });
  it("lists done and pending fields", () => {
    const { fields } = clientProfileCompletion({ ...full, industry: "" });
    expect(fields.filter(f => !f.done).map(f => f.label)).toEqual(["Industry"]);
  });
  it("uses the owner's completion wording", () => expect(CLIENT_PROFILE_COMPLETE_MESSAGE).toBe("Your profile is complete! You're ready to connect with skilled workers."));
  it("allows empty fields but refuses over-long ones", () => {
    expect(clientProfileError({})).toBe("");
    expect(clientProfileError({ business_name: "A" })).not.toBe("");
    expect(clientProfileError({ typical_needs: "x".repeat(1001) })).not.toBe("");
  });
});
