import { describe, expect, it } from "vitest";
import { allTimeZones, zoneLabel, zoneOffset } from "./timezones";

describe("timezone dropdown list", () => {
  it("offers every region, with UTC first and no duplicates", () => {
    const zones = allTimeZones();
    expect(zones[0]).toBe("UTC");
    expect(zones.length).toBeGreaterThan(300);
    expect(zones).toEqual(expect.arrayContaining(["Asia/Tokyo", "America/New_York", "Europe/London", "Australia/Sydney"]));
    expect(new Set(zones).size).toBe(zones.length);
  });
  it("keeps a saved schedule's timezone selectable even if the browser does not list it", () => {
    expect(allTimeZones("Asia/Calcutta")).toContain("Asia/Calcutta");
  });
  it("shows the GMT offset beside the name", () => {
    expect(zoneOffset("Asia/Kolkata")).toBe("GMT+5:30");
    expect(zoneLabel("Asia/Kolkata")).toBe("Asia / Kolkata (GMT+5:30)");
    expect(zoneOffset("Not/AZone")).toBe("");
  });
});
