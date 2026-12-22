import { expect, it } from "vitest";
import type { Project } from "../fixed-hiring";
import type { Connection } from "./geo";
import { connectingReturn, currentSection, fromExplore, latestRelationships, sections, taskShortcut } from "./navigation";

it("keeps the ordered destinations independent of the last selected project", () => {
  expect(sections.map(s => s.label)).toEqual(["Explore", "My Tasks", "My Connections"]);
  for (const section of sections) {
    const url = new URL(section.to, "https://example.test");
    url.searchParams.set("task", "old");
    expect(currentSection(url.pathname, url.search)).toBe(section.label);
  }
  expect(currentSection("/connecting", "?view=history")).toBe("My Tasks");
  expect(currentSection("/quotes", "?task=one")).toBeNull();
});

it("round trips list, filters and selection while keeping legacy history links local", () => {
  const search = "?list=1&q=UI+%26+UX&in=IN&task=a";
  const url = new URL(fromExplore("/dashboard?applicants=a", search), "https://example.test");
  expect(url.searchParams.get("applicants")).toBe("a");
  expect(connectingReturn(url.searchParams)).toBe("/connecting" + search);
  expect(connectingReturn(new URLSearchParams("fromConnecting=1"))).toBe("/connecting?view=history");
  expect(connectingReturn(new URLSearchParams("connectingSearch=//evil.test"))).toMatch(/^\/connecting\?/);
});

it("excludes interest and groups hired projects by identity even for namesakes", () => {
  const rows = ["first", "latest", "other", "pending"].map((task_id, i) => ({
    task_id, other_name: "Alex", kind: i === 3 ? "interest" : "task", at: "2026-01-0" + (i + 1),
  } as Connection));
  const ids = new Map([["first", "a"], ["latest", "a"], ["other", "b"]]);
  expect(latestRelationships(rows, ids)).toEqual([rows[2], rows[1]]);
  const client = rows.map(r => ({ ...r, other_id: ids.get(r.task_id) ?? null }));
  expect(latestRelationships(client, new Map())).toEqual([client[2], client[1]]);
});

const task = { id: "a", title: "Website", status: "open" };
const project: Project = {
  title: task.title, owner: true, open: true, price: 550, call: true, url: null,
  applicants: (["applied", "shortlisted", "declined"] as const).map(status => ({ status, name: status, worker: status, note: null })),
};

it("only counts actionable applicants for owned open projects and prioritises submissions", () => {
  expect(taskShortcut(true, [task], { a: project })).toEqual({
    action: "Review applicants", text: "2 applicants for Website", to: "/dashboard?applicants=a",
  });
  for (const changes of [{ owner: false }, { open: false }, { applicants: [] }]) {
    expect(taskShortcut(true, [task], { a: { ...project, ...changes } })).toBeNull();
  }
  expect(taskShortcut(true, [task, { ...task, id: "b", status: "submitted" }], { a: project })?.to).toBe("/dashboard?submission=b");
});

it("links to feedback or a private shortlist without copying a booking URL into navigation", () => {
  const worker = { ...project, owner: false };
  expect(taskShortcut(false, [], { a: worker })).toBeNull();
  const projects = { a: { ...worker, url: "https://example.test/private" } };
  expect(taskShortcut(false, [], projects)?.to).toBe("/dashboard?application=a");
  expect(taskShortcut(false, [{ ...task, status: "locked", revision_note: "Update" }], projects)?.to).toBe("/dashboard?feedback=a");
});
