import { describe, expect, it } from "vitest";
import { canRequestReopen, reopenNeedsMe, reopenPriceError, reopenRequestError, reopenTabVisible, reopenTurn } from "./reopen";

const r = { client_id: "c", worker_id: "w", amount_by: null as string | null, amount: null as number | null, status: "awaiting_worker" };
const scope = "x".repeat(100);

describe("re-opening a finished task", () => {
  it("lets only the client ask, only on a finished task with no request in progress", () => {
    expect(canRequestReopen("approved", true, null)).toBe(true);
    expect(canRequestReopen("locked", true, null)).toBe(false);
    expect(canRequestReopen("approved", false, null)).toBe(false);
    expect(canRequestReopen("approved", true, { status: "negotiating" })).toBe(false);
    expect(canRequestReopen("approved", true, { status: "declined" })).toBe(true);
  });
  it("needs a detailed scope, a positive price with no ceiling and a deadline from the client", () => {
    expect(reopenRequestError(scope, "120", "2027-01-10", "2027-01-01")).toBe("");
    expect(reopenRequestError("too short", "120", "2027-01-10", "2027-01-01")).not.toBe("");
    expect(reopenRequestError(scope, "", "2027-01-10", "2027-01-01")).not.toBe("");
    expect(reopenRequestError(scope, "40000", "2027-01-10", "2027-01-01")).toBe("");
    expect(reopenRequestError(scope, "120", "", "2027-01-01")).not.toBe("");
    expect(reopenRequestError(scope, "120", "2026-12-31", "2027-01-01")).not.toBe("");
  });
  it("shows the worker the tab only after the client has asked", () => {
    expect(reopenTabVisible("approved", false, 0)).toBe(false);
    expect(reopenTabVisible("approved", false, 1)).toBe(true);
  });
  it("lets the worker accept or reject the client's price, and the client the worker's", () => {
    const fromClient = { ...r, status: "negotiating", amount: 80, amount_by: "c" };
    expect(reopenTurn(fromClient, "w")).toBe("answer");
    const fromWorker = { ...fromClient, amount: 120, amount_by: "w" };
    expect(reopenTurn(fromWorker, "c")).toBe("answer");
    expect(reopenNeedsMe(fromWorker, "c")).toBe(true);
  });
  it("keeps the price box open to both sides at any time until a price is accepted", () => {
    const fromWorker = { ...r, status: "negotiating", amount: 120, amount_by: "w" };
    // The side that made the price on the table can still change it.
    expect(reopenTurn(fromWorker, "w")).toBe("price");
    expect(reopenNeedsMe(fromWorker, "w")).toBe(false);
    // After a rejection no price is on the table: both can send one.
    const rejected = { ...r, status: "negotiating" };
    expect(reopenTurn(rejected, "c")).toBe("price");
    expect(reopenTurn(rejected, "w")).toBe("price");
    expect(reopenNeedsMe(rejected, "w")).toBe(true);
  });
  it("gives payment to the client once a price is accepted, and closes when declined", () => {
    const agreed = { ...r, status: "agreed", amount: 120, amount_by: "w" };
    expect(reopenTurn(agreed, "c")).toBe("pay");
    expect(reopenTurn(agreed, "w")).toBe("wait");
    expect(reopenTurn({ ...agreed, status: "declined" }, "c")).toBe("none");
  });
  it("accepts positive prices without an upper limit", () => {
    expect(reopenPriceError("120")).toBe("");
    expect(reopenPriceError("40000")).toBe("");
    expect(reopenPriceError("0")).not.toBe("");
  });
});
