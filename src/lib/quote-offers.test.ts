import { describe, expect, it } from "vitest";
import { canDecideQuote, canSendQuote, quoteOfferError } from "./quotes";

const details = "Logo, colour palette and two rounds of changes.";

describe("worker quotes on a quotation request", () => {
  it("needs a positive price without an upper ceiling and a description of what it covers", () => {
    expect(quoteOfferError("150", details)).toBe("");
    expect(quoteOfferError("150.50", details)).toBe("");
    expect(quoteOfferError("", details)).not.toBe("");
    expect(quoteOfferError("0", details)).not.toBe("");
    expect(quoteOfferError("40000", details)).toBe("");
    expect(quoteOfferError("150", "too short")).not.toBe("");
  });
  it("lets a worker quote or update only while the request is open and the client has not decided", () => {
    const open = { status: "open" as const, mine: false };
    expect(canSendQuote(open, undefined)).toBe(true);
    expect(canSendQuote(open, { offer_status: "pending" })).toBe(true);
    expect(canSendQuote(open, { offer_status: "rejected" })).toBe(false);
    expect(canSendQuote({ status: "closed", mine: false }, undefined)).toBe(false);
    expect(canSendQuote({ status: "open", mine: true }, undefined)).toBe(false);
  });
  it("gives Accept and Reject only to the client, on a pending quote of an open request", () => {
    expect(canDecideQuote({ status: "open", mine: true }, { offer_status: "pending" })).toBe(true);
    expect(canDecideQuote({ status: "open", mine: false }, { offer_status: "pending" })).toBe(false);
    expect(canDecideQuote({ status: "open", mine: true }, { offer_status: "rejected" })).toBe(false);
    expect(canDecideQuote({ status: "closed", mine: true }, { offer_status: "accepted" })).toBe(false);
  });
});
