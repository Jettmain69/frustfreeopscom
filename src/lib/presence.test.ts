import { describe, expect, it } from "vitest";
import { formatLastSeen, isOnline } from "./presence";

const now = new Date("2026-01-01T12:00:00Z").getTime();
const ago = (ms: number) => new Date(now - ms).toISOString();

describe("formatLastSeen", () => {
  it("shows Active now within 5 minutes", () => { expect(formatLastSeen(ago(60_000), now)).toBe("Active now"); expect(isOnline(ago(60_000), now)).toBe(true); });
  it("shows minutes", () => { expect(formatLastSeen(ago(12 * 60_000), now)).toBe("Active 12 mins ago"); expect(isOnline(ago(12 * 60_000), now)).toBe(false); });
  it("shows hours", () => expect(formatLastSeen(ago(3 * 3_600_000), now)).toBe("Active 3 hours ago"));
  it("handles never seen", () => expect(formatLastSeen(null, now)).toBe("Not active yet"));
});
