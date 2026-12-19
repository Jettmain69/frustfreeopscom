import { describe, expect, it } from "vitest";
import { campaignView, counterLink, foundingCta, formatCount, sectionCopy, type Campaign, type FoundingStatus } from "./founding";

const campaign = (over: Partial<Campaign> = {}): Campaign => ({ active: true, client_cap: 500, worker_cap: 500, client_awarded: 0, worker_awarded: 0, ...over });
const status = (over: Partial<FoundingStatus> = {}): FoundingStatus => ({ member: false, role: "client", awarded_at: null, missing: [], eligible: true, role_full: false, active: true, ...over });

describe("founding campaign wording", () => {
  it("invites visitors to the first 1,000 while places remain", () => {
    const v = campaignView(campaign({ client_awarded: 120, worker_awarded: 30 }));
    expect(v).toMatchObject({ open: true, total: 1000, awarded: 150, remaining: 850, note: null, openRole: null, percent: 15 });
    expect(sectionCopy(v.open, v.total)).toEqual({ lead: "Join Our First ", accent: "1,000 Members", sub: "Join early and help shape the future of FrustFreeOps." });
    expect(foundingCta(v, false, null)).toEqual({ label: "Become a Founding Member", to: "/auth?mode=signup", arrow: true });
  });
  it("says which category is left when one allocation is full, and sends visitors to that one", () => {
    const v = campaignView(campaign({ client_awarded: 500, worker_awarded: 499 }));
    expect(v).toMatchObject({ open: true, remaining: 1, openRole: "worker" });
    expect(v.note).toBe("Client founding memberships are fully claimed. Freelancer memberships are still available.");
    expect(foundingCta(v, false, null).to).toBe("/auth?mode=signup&role=worker");
    expect(campaignView(campaign({ worker_awarded: 500 })).note).toBe("Freelancer founding memberships are fully claimed. Client memberships are still available.");
  });
  it("switches to the community wording once both are filled, marked complete or switched off", () => {
    for (const c of [campaign({ client_awarded: 500, worker_awarded: 500 }), campaign({ active: false }), undefined]) {
      const v = campaignView(c);
      expect(v.open).toBe(false);
      expect(sectionCopy(v.open, v.total)).toEqual({ lead: "Our Growing ", accent: "Community", sub: "Connecting clients and freelancers around the world." });
      expect(foundingCta(v, false, null)).toEqual({ label: "Join FrustFreeOps", to: "/auth?mode=signup", arrow: true });
    }
  });
  it("shows signed-in members their own standing instead of registration", () => {
    const open = campaignView(campaign()), closed = campaignView(campaign({ active: false }));
    expect(foundingCta(open, true, status({ member: true }))).toEqual({ label: "You're a Founding Member", to: null, arrow: false });
    expect(foundingCta(closed, true, status({ member: true })).label).toBe("You're a Founding Member");
    expect(foundingCta(open, true, status({ eligible: false, missing: ["terms"] }))).toEqual({ label: "Complete Your Profile", to: "/dashboard", arrow: true });
    // Never promise a badge that is gone: a full category or a finished campaign gets a plain dashboard link.
    expect(foundingCta(open, true, status({ eligible: false, missing: ["country"], role_full: true })).label).toBe("Open your dashboard");
    expect(foundingCta(closed, true, status({ eligible: false, missing: ["terms"] })).label).toBe("Open your dashboard");
    expect(foundingCta(open, true, undefined).label).toBe("Open your dashboard");
  });
  it("routes the counters", () => {
    expect(counterLink("client", false)).toBe("/auth?mode=signup&role=client");
    expect(counterLink("worker", false)).toBe("/auth?mode=signup&role=worker");
    expect(counterLink("worker", true)).toBe("/dashboard");
    expect(formatCount(1234)).toBe("1,234");
  });
});
