import { describe, expect, it } from "vitest";
import { isDriveLink } from "./drive";
describe("isDriveLink", () => {
  it("accepts Google Drive and Docs links", () => {
    expect(isDriveLink("https://drive.google.com/file/d/abc/view")).toBe(true);
    expect(isDriveLink("https://docs.google.com/document/d/abc")).toBe(true);
  });
  it("rejects other links", () => {
    expect(isDriveLink("https://dropbox.com/s/abc")).toBe(false);
    expect(isDriveLink("http://drive.google.com/file")).toBe(false);
    expect(isDriveLink("")).toBe(false);
  });
});
