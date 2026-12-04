import { describe, expect, it } from "vitest";
import { highValueBlocked, HIGH_VALUE_COMING_SOON } from "./task-lifecycle";
import { canClientCancel, canClientEdit, cancellationFeeRate, formatInZone, isMeetingLink, pricingTier, protectionFee, zonedTimeToIso } from "./task-lifecycle";
import { taskFormSchema } from "./tasks";

describe("high-value switch", () => {
  it("blocks $400+ and open budgets while off, never standard tasks", () => {
    expect(highValueBlocked(400, false)).toBe(true);
    expect(highValueBlocked(null, false)).toBe(true);
    expect(highValueBlocked(399.99, false)).toBe(false);
  });
  it("blocks nothing once switched on", () => {
    expect(highValueBlocked(400, true)).toBe(false);
    expect(highValueBlocked(null, true)).toBe(false);
  });
  it("uses the agreed Coming Soon wording", () => {
    expect(HIGH_VALUE_COMING_SOON).toBe("High-value scheduled projects are launching soon. Standard tasks are live now.");
  });
});

describe("pricing tier", () => {
  it("is standard under $400 and scheduled at $400, above, or with no budget", () => {
    expect(pricingTier(399.99)).toBe("standard");
    expect(pricingTier(400)).toBe("scheduled");
    expect(pricingTier(1200)).toBe("scheduled");
    expect(pricingTier(null)).toBe("scheduled");
  });
  it("allows posting without any budget", () => {
    expect(taskFormSchema.safeParse({ title: "t", description: "d", category: "Research", fixed_price: "", deadline: "2030-01-01" }).success).toBe(true);
  });
});

describe("project protection and cancellation", () => {
  it("charges 3% for protection", () => {
    expect(protectionFee(500, true)).toBe(15);
    expect(protectionFee(500, false)).toBe(0);
  });
  it("charges 3%, 4% then 5% by thirds of the time from assignment to the deadline", () => {
    const assigned = new Date("2030-01-01T00:00:00Z"), deadline = new Date("2030-01-10T00:00:00Z");
    expect(cancellationFeeRate(assigned, deadline, new Date("2030-01-02T00:00:00Z"))).toBe(0.03);
    expect(cancellationFeeRate(assigned, deadline, new Date("2030-01-05T00:00:00Z"))).toBe(0.04);
    expect(cancellationFeeRate(assigned, deadline, new Date("2030-01-08T00:00:00Z"))).toBe(0.05);
    expect(cancellationFeeRate(assigned, deadline, new Date("2030-01-11T00:00:00Z"))).toBe(0.05);
    expect(cancellationFeeRate(assigned, null, new Date("2030-01-02T00:00:00Z"))).toBe(0.05);
  });
  it("offers cancel on a funded task before and after a worker is assigned, until the work is delivered", () => {
    const base = { status: "open" as const, paid_at: "2026-01-01", locked_by: null };
    expect(canClientCancel(base)).toBe(true);
    expect(canClientCancel({ ...base, status: "agreement_pending" })).toBe(true);
    expect(canClientCancel({ ...base, status: "locked", locked_by: "w" })).toBe(true);
    expect(canClientCancel({ ...base, status: "submitted", locked_by: "w" })).toBe(false);
    expect(canClientCancel({ ...base, status: "approved", locked_by: "w" })).toBe(false);
  });
});

describe("editing", () => {
  it("is allowed only before the task is live", () => {
    for (const s of ["pending_price_review", "needs_client_revision", "payment_due", "scheduling_open"] as const) expect(canClientEdit(s)).toBe(true);
    for (const s of ["open", "locked", "submitted", "approved"] as const) expect(canClientEdit(s)).toBe(false);
  });
});

describe("timezones", () => {
  it("converts a local wall time in a zone to UTC", () => {
    expect(zonedTimeToIso("2030-01-15T10:00", "Asia/Kolkata")).toBe("2030-01-15T04:30:00.000Z");
    expect(zonedTimeToIso("2030-07-01T09:00", "America/New_York")).toBe("2030-07-01T13:00:00.000Z");
  });
});

describe("cancel availability after lock", () => {
  it("lets a client withdraw a task they have not paid for yet, at no charge", () => {
    const unpaid = { status: "payment_due" as const, paid_at: null, locked_by: null, active_negotiation_id: null };
    expect(canClientCancel(unpaid)).toBe(true);
    expect(canClientCancel({ ...unpaid, status: "open" })).toBe(false);
    expect(canClientCancel({ ...unpaid, status: "locked" })).toBe(false);
  });
});

describe("formatInZone", () => {
  it("formats a saved slot with its timezone without throwing", () => {
    expect(formatInZone("2026-12-01T03:31:00Z", "Asia/Calcutta")).toMatch(/2026/);
  });
});

describe("call meeting link", () => {
  it("accepts https meeting links and rejects anything else", () => {
    expect(isMeetingLink("https://meet.google.com/abc-defg-hij")).toBe(true);
    expect(isMeetingLink(" https://zoom.us/j/123456789 ")).toBe(true);
    expect(isMeetingLink("http://zoom.us/j/123456789")).toBe(false);
    expect(isMeetingLink("meet.google.com/abc")).toBe(false);
    expect(isMeetingLink("https://meet.google.com/abc and more")).toBe(false);
    expect(isMeetingLink("")).toBe(false);
  });
});
