import { describe, expect, it } from "vitest";
import { groupByCategory, postedAgo, roadmapFor, searchSuggestions } from "./explorer";
import { filterTasks } from "./tasks";

describe("Coming Soon on Home", () => {
  it("shows High-Value Projects only to workers", () => expect(roadmapFor("worker", false).map(i => i.title)).toEqual(["High-Value Projects"]));
  it("shows Managed Hiring only to clients", () => expect(roadmapFor("client", false).map(i => i.title)).toEqual(["Managed Hiring"]));
  it("drops High-Value Projects once that flow is live", () => expect(roadmapFor("worker", true)).toEqual([]));
});

describe("explorer search", () => {
  const tasks = [
    { category: "Design", tags: ["Logo", "Figma"], title: "A", price: 10 },
    { category: "Design", tags: ["figma"], title: "B", price: 20 },
    { category: "Research", tags: null, title: "C", price: 30 },
  ];
  it("suggests the most used tags and categories first, without duplicates", () => expect(searchSuggestions(tasks).slice(0, 2)).toEqual(["Design", "Figma"]));
  it("narrows suggestions to what is being typed", () => expect(searchSuggestions(tasks, "fi")).toEqual(["Figma"]));
  it("finds tasks by a suggested category keyword", () => expect(filterTasks(tasks, { category: "all", minPrice: "", maxPrice: "", search: "research" }).map(t => t.title)).toEqual(["C"]));
});

describe("posted time", () => {
  const now = Date.parse("2026-12-02T12:00:00Z");
  it("reads as hours ago", () => expect(postedAgo("2026-12-02T10:00:00Z", now)).toBe("Posted 2 hours ago"));
  it("reads as one day ago", () => expect(postedAgo("2026-12-01T11:00:00Z", now)).toBe("Posted 1 day ago"));
  it("reads as just now", () => expect(postedAgo("2026-12-02T11:59:40Z", now)).toBe("Posted just now"));
});

describe("category rows on Home", () => {
  const tasks = [{ id: 1, category: "Research" }, { id: 2, category: "Design" }, { id: 3, category: "Research" }, { id: 4, category: "Zebra" }];
  it("makes one row per category that has tasks, in the category order, keeping task order", () => {
    expect(groupByCategory(tasks, ["Design", "Translation", "Research"]).map(r => [r.category, r.tasks.map(t => t.id)])).toEqual([["Design", [2]], ["Research", [1, 3]], ["Zebra", [4]]]);
  });
});
