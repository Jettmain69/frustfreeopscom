import { describe, expect, it } from "vitest";
import { isSecureLink } from "./links";
describe("isSecureLink", () => {
  it("accepts any secure link, not only Google Drive", () => {
    expect(isSecureLink("https://drive.google.com/file/d/abc/view")).toBe(true);
    expect(isSecureLink("https://dropbox.com/s/abc")).toBe(true);
    expect(isSecureLink(" https://www.figma.com/file/x?node=1 ")).toBe(true);
  });
  it("rejects links that are not secure or not links", () => {
    expect(isSecureLink("http://drive.google.com/file")).toBe(false);
    expect(isSecureLink("https://")).toBe(false);
    expect(isSecureLink("javascript:alert(1)")).toBe(false);
    expect(isSecureLink("")).toBe(false);
  });
});
