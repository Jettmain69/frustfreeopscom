import { describe, expect, it } from "vitest";
import { addSkillTag, MAX_SKILL_TAGS } from "./skill-tags";

describe("worker skill tags", () => {
  it("adds a trimmed tag and ignores blanks and duplicates in any letter case", () => {
    expect(addSkillTag([], "  SEO Specialist ")).toEqual({ tags: ["SEO Specialist"], error: "" });
    expect(addSkillTag(["SEO Specialist"], "seo specialist").tags).toEqual(["SEO Specialist"]);
    expect(addSkillTag(["Copywriting"], "   ").tags).toEqual(["Copywriting"]);
  });
  it("refuses a 13th tag and tags longer than 40 characters", () => {
    const full = Array.from({ length: MAX_SKILL_TAGS }, (_, i) => `Skill ${i}`);
    expect(addSkillTag(full, "One more").tags).toHaveLength(12);
    expect(addSkillTag(full, "One more").error).not.toBe("");
    expect(addSkillTag([], "x".repeat(41))).toEqual({ tags: [], error: expect.stringContaining("40") });
  });
});

describe("skill suggestions at sign-up", () => {
  it("offers skills to tap, leaves out chosen ones and follows what is typed", async () => {
    const { skillSuggestions } = await import("./skill-tags");
    expect(skillSuggestions([], "").length).toBeGreaterThan(0);
    expect(skillSuggestions(["video editor"], "")).not.toContain("Video Editor");
    expect(skillSuggestions([], "design")).toEqual(["UI/UX Design", "Graphic Design"]);
  });
});
