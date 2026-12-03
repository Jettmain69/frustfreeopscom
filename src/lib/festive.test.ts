import { describe, expect, it } from "vitest";
import { isFestiveSeason } from "./festive";
import { canStartMemberChat, directMessageError, unreadForViewer, type DirectMessage } from "./direct-messages";
import { HOME_CATEGORIES, homeRows } from "./explorer";

describe("Christmas decorations", () => {
  it("are removed exactly at 00:00 IST on 1 January 2027", () => {
    expect(isFestiveSeason(new Date("2026-12-03T12:00:00+05:30"))).toBe(true);
    expect(isFestiveSeason(new Date("2026-12-31T23:59:59+05:30"))).toBe(true);
    expect(isFestiveSeason(new Date("2027-01-01T00:00:00+05:30"))).toBe(false);
    expect(isFestiveSeason(new Date("2026-12-31T18:30:00Z"))).toBe(false);
    expect(isFestiveSeason(new Date("2027-12-25T12:00:00+05:30"))).toBe(false);
    expect(isFestiveSeason(new Date("2026-11-30T23:59:59+05:30"))).toBe(false);
  });
});

describe("team messages", () => {
  it("lets only team members start a chat with a member", () => {
    expect(canStartMemberChat("support")).toBe(true);
    expect(canStartMemberChat("super_admin")).toBe(true);
    for (const none of [null, undefined, ""]) expect(canStartMemberChat(none)).toBe(false);
  });
  it("rejects empty and overlong messages", () => {
    expect(directMessageError("   ")).toMatch(/Write a message/);
    expect(directMessageError("x".repeat(2001))).toMatch(/under 2000/);
    expect(directMessageError("Please keep contact on the platform.")).toBeNull();
  });
  it("counts as unread only what the other side sent", () => {
    const m = (from_staff: boolean, read_at: string | null): DirectMessage => ({ id: `${from_staff}${read_at}`, sender_name: "A", from_staff, kind: "message", body: "b", created_at: "2026-12-04T00:00:00Z", read_at, report_code: null });
    const list = [m(true, null), m(true, "2026-12-04T01:00:00Z"), m(false, null)];
    expect(unreadForViewer(list, false)).toBe(1);
    expect(unreadForViewer(list, true)).toBe(1);
  });
});

describe("Home category rows", () => {
  const t = (category: string, tags: string[] = []) => ({ category, tags });
  it("always lists Data Entry, Social Media, Video Editing, Research and Design in that order, even when empty", () => {
    expect(homeRows([]).map(r => r.category)).toEqual(["Data Entry", "Social Media", "Video Editing", "Research", "Design"]);
    expect(homeRows([]).every(r => r.tasks.length === 0)).toBe(true);
    expect([...HOME_CATEGORIES]).toEqual(["Data Entry", "Social Media", "Video Editing", "Research", "Design"]);
  });
  it("puts a task under the category it is posted in or tagged with, and keeps other categories after the fixed ones", () => {
    const design = t("Design"), tagged = t("Other", ["video editing"]), support = t("Customer Support");
    const rows = homeRows([design, tagged, support]);
    expect(rows.find(r => r.category === "Design")?.tasks).toEqual([design]);
    expect(rows.find(r => r.category === "Video Editing")?.tasks).toEqual([tagged]);
    expect(rows.find(r => r.category === "Social Media")?.tasks).toEqual([]);
    expect(rows.slice(5).map(r => r.category)).toEqual(["Customer Support", "Other"]);
  });
});
