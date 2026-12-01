import { describe, expect, it } from "vitest";
import { describeActivity } from "./activity";

describe("describeActivity", () => {
  it("explains an update in plain English without raw code", () => {
    const lines = describeActivity({ operation: "UPDATE", changes: { status: { before: "pending_price_review", after: "payment_due" }, approved_price: { before: null, after: 25 } } });
    expect(lines).toEqual(["These details were changed:", "Status changed from pending price review to payment due", "Approved price was set to $25.00"]);
  });
  it("skips empty and internal fields on new records", () => {
    const lines = describeActivity({ operation: "INSERT", changes: { id: { before: null, after: "x" }, amount: { before: null, after: 10 }, failed_at: { before: null, after: null } } });
    expect(lines).toEqual(["A new record was created with:", "Amount: $10.00"]);
  });
});
