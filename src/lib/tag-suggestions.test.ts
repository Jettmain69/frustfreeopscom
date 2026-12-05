import { describe, expect, it } from "vitest";
import { suggestTags } from "./tag-suggestions";
import { TASK_CATEGORIES } from "./tasks";

describe("suggestTags", () => {
  it("offers nothing before a category or any words are given", () => expect(suggestTags({})).toEqual([]));
  it.each(TASK_CATEGORIES)("has starter tags for %s", category => expect(suggestTags({ category }).length).toBeGreaterThan(0));
  it("puts tags named in the task's own words first", () => {
    const tags = suggestTags({ category: "Design", title: "Logo for my bakery", description: "Made in Canva please" });
    expect(tags.slice(0, 2)).toEqual(["Logo Design", "Canva"]);
  });
  it("leaves out tags already chosen, whatever their case, and never repeats one", () => {
    const tags = suggestTags({ category: "Design", title: "Logo" }, ["logo design"]);
    expect(tags).not.toContain("Logo Design");
    expect(new Set(tags).size).toBe(tags.length);
  });
  it("respects the limit", () => expect(suggestTags({ category: "Web Development / Software" }, [], 3)).toHaveLength(3));
  it("includes the web development category", () => expect(TASK_CATEGORIES).toContain("Web Development / Software"));
});
