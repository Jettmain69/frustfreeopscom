import { describe, expect, it } from "vitest";
import { describeLoginDevice, parseLoginSessions } from "./login-sessions";

const windowsChrome = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
const iphoneSafari = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1";

describe("login session display", () => {
  it("names a desktop browser and platform", () => {
    expect(describeLoginDevice(windowsChrome)).toEqual({ name: "Chrome on Windows", mobile: false });
  });

  it("names a phone without exposing its full user agent", () => {
    expect(describeLoginDevice(iphoneSafari)).toEqual({ name: "Safari on iPhone", mobile: true });
  });

  it("keeps only valid, safe session fields", () => {
    expect(parseLoginSessions([{ id: "session-1", created_at: "2026-12-16T00:00:00Z", last_active_at: "2026-12-16T01:00:00Z", user_agent: windowsChrome, is_current: true, ip: "not exposed" }, { id: "bad" }, null])).toEqual([{ id: "session-1", createdAt: "2026-12-16T00:00:00Z", lastActiveAt: "2026-12-16T01:00:00Z", userAgent: windowsChrome, isCurrent: true }]);
  });

  it("handles an unavailable device description", () => {
    expect(describeLoginDevice("")).toEqual({ name: "Unknown device", mobile: false });
    expect(parseLoginSessions(null)).toEqual([]);
  });
});
