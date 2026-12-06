import { describe, expect, it } from "vitest";
import { keyBytes, pushSupportFor } from "./push";

describe("push notification support", () => {
  const base = { hasApis: true, embedded: false, ios: false, standalone: false };
  it("works in a normal browser tab", () => expect(pushSupportFor(base)).toBe("ok"));
  it("asks iPhone users to add the app to the Home Screen first", () => expect(pushSupportFor({ ...base, ios: true, hasApis: false })).toBe("needs-install"));
  it("works on iPhone once opened from the Home Screen", () => expect(pushSupportFor({ ...base, ios: true, standalone: true })).toBe("ok"));
  it("cannot be turned on inside an embedded preview", () => expect(pushSupportFor({ ...base, embedded: true })).toBe("embedded"));
  it("reports browsers without push support", () => expect(pushSupportFor({ ...base, hasApis: false })).toBe("unsupported"));
  it("decodes a URL-safe public key to its 65 raw bytes", () => {
    const bytes = Uint8Array.from({ length: 65 }, (_, i) => (i * 7 + 250) % 256);
    const key = btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
    expect(Array.from(keyBytes(key))).toEqual(Array.from(bytes));
  });
});
