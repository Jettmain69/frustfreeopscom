import { describe, expect, it } from "vitest";
import { canOfferRevision, canRequestRevision, revisionNeedsMe, revisionStatusLabel, revisionTabVisible } from "./revisions";

describe("revision round rules", () => {
  it("shows the tab only once work has been approved, or when a round already exists", () => {
    expect(revisionTabVisible("locked", 0)).toBe(false);
    expect(revisionTabVisible("submitted", 0)).toBe(false);
    expect(revisionTabVisible("approved", 0)).toBe(true);
    expect(revisionTabVisible("resolved", 1)).toBe(true);
  });

  it("lets only the client request, on approved work, one round at a time", () => {
    expect(canRequestRevision("approved", [], true)).toBe(true);
    expect(canRequestRevision("approved", [], false)).toBe(false);
    expect(canRequestRevision("submitted", [], true)).toBe(false);
    expect(canRequestRevision("approved", [{ status: "requested" }], true)).toBe(false);
    expect(canRequestRevision("approved", [{ status: "responded" }], true)).toBe(false);
    expect(canRequestRevision("approved", [{ status: "declined" }, { status: "approved" }], true)).toBe(true);
  });

  it("lets the worker offer a revision on approved work, one round at a time", () => {
    expect(canOfferRevision("approved", [], false)).toBe(true);
    expect(canOfferRevision("approved", [], true)).toBe(false);
    expect(canOfferRevision("submitted", [], false)).toBe(false);
    expect(canOfferRevision("approved", [{ status: "responded" }], false)).toBe(false);
    expect(canOfferRevision("approved", [{ status: "declined" }], false)).toBe(true);
  });

  it("asks the worker to respond first, then the client to decide", () => {
    expect(revisionNeedsMe([{ status: "requested" }], false)).toBe(true);
    expect(revisionNeedsMe([{ status: "requested" }], true)).toBe(false);
    expect(revisionNeedsMe([{ status: "responded" }], true)).toBe(true);
    expect(revisionNeedsMe([{ status: "approved" }], true)).toBe(false);
  });

  it("words each status for the person reading it", () => {
    expect(revisionStatusLabel("requested", false)).toContain("your response is needed");
    expect(revisionStatusLabel("responded", true)).toContain("approve or decline");
    expect(revisionStatusLabel("approved", true)).toBe("Revision approved");
    expect(revisionStatusLabel("declined", false)).toBe("Revision declined");
  });
});
