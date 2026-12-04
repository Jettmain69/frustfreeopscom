import { describe, expect, it } from "vitest";
import { canRequestReopen, reopenPriceError, reopenTabVisible, reopenTurn } from "./reopen";

const r = { client_id: "c", worker_id: "w", amount_by: null as string | null, status: "awaiting_worker" };

describe("re-opening a finished task", () => {
  it("lets only the client ask, only on a finished task with no request in progress", () => {
    expect(canRequestReopen("approved", true, null)).toBe(true);
    expect(canRequestReopen("locked", true, null)).toBe(false);
    expect(canRequestReopen("approved", false, null)).toBe(false);
    expect(canRequestReopen("approved", true, { status: "negotiating" })).toBe(false);
    expect(canRequestReopen("approved", true, { status: "declined" })).toBe(true);
  });
  it("shows the worker the price box only after the client has asked", () => {
    expect(reopenTabVisible("approved", false, 0)).toBe(false);
    expect(reopenTabVisible("approved", false, 1)).toBe(true);
    expect(reopenTurn(r, "w")).toBe("price");
    expect(reopenTurn(r, "c")).toBe("wait");
  });
  it("gives the answer to whoever did not make the last offer, and payment to the client once agreed", () => {
    const offer = { ...r, status: "negotiating", amount_by: "w" };
    expect(reopenTurn(offer, "c")).toBe("answer");
    expect(reopenTurn(offer, "w")).toBe("wait");
    expect(reopenTurn({ ...offer, status: "agreed" }, "c")).toBe("pay");
    expect(reopenTurn({ ...offer, status: "agreed" }, "w")).toBe("wait");
    expect(reopenTurn({ ...offer, status: "declined" }, "c")).toBe("none");
  });
  it("accepts only prices under $400", () => {
    expect(reopenPriceError("120")).toBe("");
    expect(reopenPriceError("400")).not.toBe("");
    expect(reopenPriceError("0")).not.toBe("");
  });
});
