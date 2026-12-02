import { describe, expect, it } from "vitest";
import { avatarFileError, avatarPath, initials } from "./avatar";

describe("profile picture rules", () => {
  it("accepts PNG, JPG and WebP up to 2 MB", () => {
    for (const type of ["image/png", "image/jpeg", "image/webp"]) expect(avatarFileError({ type, size: 2 * 1024 * 1024 })).toBeNull();
  });
  it("rejects other file types and pictures over 2 MB", () => {
    expect(avatarFileError({ type: "application/pdf", size: 10 })).toMatch(/PNG, JPG or WebP/);
    expect(avatarFileError({ type: "image/gif", size: 10 })).toMatch(/PNG, JPG or WebP/);
    expect(avatarFileError({ type: "image/png", size: 2 * 1024 * 1024 + 1 })).toMatch(/2 MB/);
  });
  it("stores each picture inside the member's own folder", () => {
    expect(avatarPath("abc", "image/jpeg", 1700000000000)).toBe("abc/avatar-1700000000000.jpg");
    expect(avatarPath("abc", "image/png", 5)).toMatch(/^abc\/avatar-[0-9]+\.png$/);
  });
  it("falls back to initials when there is no picture", () => {
    expect(initials("Dhruva Naik")).toBe("DN");
    expect(initials(null)).toBe("?");
  });
});
