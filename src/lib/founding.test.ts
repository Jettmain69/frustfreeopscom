import { describe, expect, it } from "vitest";
import { BENEFITS, campaignView, cardDetails, COMMUNITY_COPY, counterLink, foundingCta, formatCount, homepageStage, joinCta, memberAction, previewCode, QUALIFY_STEPS, roleAvailability, SHARE_TEXT, type Campaign, type FoundingStatus } from "./founding";

const campaign = (over: Partial<Campaign> = {}): Campaign => ({ active: true, client_cap: 500, worker_cap: 500, client_awarded: 0, worker_awarded: 0, ...over });
const status = (over: Partial<FoundingStatus> = {}): FoundingStatus => ({ member: false, role: "client", awarded_at: null, missing: [], eligible: true, role_full: false, active: true, ...over });

describe("Founding 1,000 wording", () => {
  it("counts awards and what is left per role", () => {
    const v = campaignView(campaign({ client_awarded: 120, worker_awarded: 30 }));
    expect(v).toMatchObject({ open: true, total: 1000, awarded: 150, remaining: 850, clientLeft: 380, workerLeft: 470, openRole: null, percent: 15 });
    expect(roleAvailability(v, "client")).toBe("380 of 500 client memberships available");
    expect(roleAvailability(v, "worker")).toBe("470 of 500 professional memberships available");
  });
  it("says a role is full instead of offering it, while the other stays open", () => {
    const v = campaignView(campaign({ client_awarded: 500, worker_awarded: 499 }));
    expect(v).toMatchObject({ open: true, remaining: 1, openRole: "worker" });
    expect(roleAvailability(v, "client")).toBe("All founding client memberships have been awarded.");
    expect(roleAvailability(campaignView(campaign({ worker_awarded: 500 })), "worker")).toBe("All founding professional memberships have been awarded.");
    expect(roleAvailability(v, "worker")).toBe("1 of 500 professional memberships available");
  });
  it("shows no counters below 25 awards, a progress line from 25 and community totals from 100", () => {
    expect([0, 24, 25, 99, 100, 1000].map(homepageStage)).toEqual(["card", "card", "progress", "progress", "stats", "stats"]);
  });
  it("switches to the community wording once both are filled, marked complete or switched off", () => {
    for (const c of [campaign({ client_awarded: 500, worker_awarded: 500 }), campaign({ active: false }), undefined]) expect(campaignView(c).open).toBe(false);
    expect(COMMUNITY_COPY).toEqual({ lead: "Our Growing ", accent: "Community", sub: "Connecting clients and professionals around the world." });
    expect(foundingCta(false, null)).toEqual({ label: "Join FrustFreeOps", to: "/auth?mode=signup", arrow: true });
    expect(foundingCta(true, status({ member: true }))).toEqual({ label: "You're a Founding Member", to: null, arrow: false });
    expect(foundingCta(true, status()).label).toBe("Open your dashboard");
  });
  it("uses the registration route of the chosen role", () => {
    expect(joinCta("client")).toEqual({ label: "Join as a Client", to: "/auth?mode=signup&role=client" });
    expect(joinCta("worker")).toEqual({ label: "Join as a Professional", to: "/auth?mode=signup&role=worker" });
  });
  it("shows a visitor a labelled preview with no real number, and a member their own record", () => {
    expect(previewCode("client")).toBe("FFO-C-XXXX");
    expect(cardDetails(null, "worker")).toEqual({ name: "Your Name", role: "worker", code: "FFO-F-XXXX", since: null, preview: true });
    // Someone signed in without a membership still sees the preview, never a number.
    expect(cardDetails(status({ name: "Asha" }), "client").preview).toBe(true);
    const mine = status({ member: true, status: "active", code: "FFO-C-0001", name: "Sukesh", awarded_at: "2026-12-19T10:00:00Z" });
    expect(cardDetails(mine, "worker")).toEqual({ name: "Sukesh", role: "client", code: "FFO-C-0001", since: "December 2026", preview: false });
    // A suspended membership keeps its card and number; a removed one shows none.
    expect(cardDetails({ ...mine, member: false, status: "suspended" }, "client").code).toBe("FFO-C-0001");
    expect(cardDetails({ ...mine, member: false, status: "revoked", code: null }, "client").preview).toBe(true);
  });
  it("sends a signed-in member to their card, their profile or their dashboard", () => {
    expect(memberAction(status({ member: true, status: "active", code: "FFO-F-0007" }))).toEqual({ label: "View My Card", to: "/settings#founding-membership" });
    expect(memberAction(status({ eligible: false, missing: ["terms"] }))).toEqual({ label: "Complete Your Profile", to: "/dashboard" });
    // Never promise a place that is gone.
    expect(memberAction(status({ eligible: false, missing: ["country"], role_full: true })).label).toBe("Open your dashboard");
    expect(memberAction(status({ eligible: false, missing: ["terms"], active: false })).label).toBe("Open your dashboard");
    expect(memberAction(undefined).label).toBe("Open your dashboard");
  });
  it("keeps the owner's wording", () => {
    expect(BENEFITS).toEqual(["Personalised digital membership card", "Permanent Founding Member badge", "Unique membership number", "Early access to selected features"]);
    expect(QUALIFY_STEPS).toHaveLength(3);
    expect(SHARE_TEXT).toBe("I'm proud to be one of the first 1,000 members of FrustFreeOps.\n\nConnecting Intent with Impact.\n\nDiscover FrustFreeOps at https://frustfreeops.com");
  });
  it("routes the counters", () => {
    expect(counterLink("client", false)).toBe("/auth?mode=signup&role=client");
    expect(counterLink("worker", true)).toBe("/dashboard");
    expect(formatCount(1234)).toBe("1,234");
  });
});
