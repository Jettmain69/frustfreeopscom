import { expect, it } from "vitest";
import { attachmentError, attachmentPath, MAX_ATTACHMENT_BYTES, supportTicketSchema } from "./support";

const ticket = { subject: "Withdrawal failed", category: "payments", description: "My $10 withdrawal did not go through." };

it("needs a subject, a known category and a real description", () => {
  expect(supportTicketSchema.safeParse(ticket).success).toBe(true);
  expect(supportTicketSchema.safeParse({ ...ticket, subject: "Hi" }).success).toBe(false);
  expect(supportTicketSchema.safeParse({ ...ticket, category: "billing" }).success).toBe(false);
  expect(supportTicketSchema.safeParse({ ...ticket, description: "Broken" }).success).toBe(false);
});
it("accepts screenshots and PDFs up to 5 MB only", () => {
  expect(attachmentError({ size: MAX_ATTACHMENT_BYTES, type: "image/png" })).toBeNull();
  expect(attachmentError({ size: 1000, type: "application/pdf" })).toBeNull();
  expect(attachmentError({ size: MAX_ATTACHMENT_BYTES + 1, type: "image/png" })).toMatch(/5 MB/);
  expect(attachmentError({ size: 1000, type: "application/zip" })).toMatch(/PNG/);
});
it("stores a file in its owner's folder", () => {
  expect(attachmentPath("user-1", "Screen Shot.PNG", "abc")).toBe("user-1/abc.png");
  expect(attachmentPath("user-1", "noext", "abc")).toBe("user-1/abc.noext");
});
