import { describe, expect, it } from "vitest";
import { freshNotifications, notificationKey } from "./notifications";

const n = (id: string, created_at: string, read_at: string | null = null) => ({ id, created_at, read_at });

describe("notification popups", () => {
  it("does not pop up what was already there when the app opened", () => expect(freshNotifications(null, [n("a", "t1")])).toEqual([]));
  it("pops up an unread notification that arrived after the last check", () => {
    const seen = new Set([notificationKey(n("a", "t1"))]);
    expect(freshNotifications(seen, [n("a", "t1"), n("b", "t2")]).map(x => x.id)).toEqual(["b"]);
  });
  it("pops up again when the same notification fires a second time", () => {
    const seen = new Set([notificationKey(n("a", "t1"))]);
    expect(freshNotifications(seen, [n("a", "t2")]).map(x => x.id)).toEqual(["a"]);
  });
  it("stays quiet for notifications already read", () => expect(freshNotifications(new Set(), [n("a", "t1", "t1")])).toEqual([]));
});

describe("popups missed while away", () => {
  it("announces unread notifications once on the next visit", async () => {
    const { unannounced, rememberAnnounced, notificationHeadline } = await import("./notifications");
    const list = [n("a", "t1"), n("b", "t2", "t3")];
    expect(unannounced([], list).map(x => x.id)).toEqual(["a"]);
    expect(unannounced(rememberAnnounced([], list.map(notificationKey)), list)).toEqual([]);
    expect(notificationHeadline("direct_selected", "Logo")).toBe("Your request was accepted");
    expect(notificationHeadline("unknown", "Logo")).toBe("Logo");
  });
});
