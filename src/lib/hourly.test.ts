import { describe, expect, it } from "vitest";
import { formatDuration, hourlyAmount, hourlyLabel, hourlyOfferError, hourlyProjectProgress, isHourly, reportedHoursError, secondsToHours, trackedSeconds } from "./hourly";

describe("hourly tasks", () => {
  it("keeps exactly one whole-project milestone until final delivery, independent of hours", () => {
    for (const status of ["open", "agreement_pending", "locked", "disputed", "cancelled", "taken_down"]) {
      expect(hourlyProjectProgress(status)).toEqual({ done: 0, total: 1, percent: 0, reviewNeeded: false });
    }
    expect(hourlyProjectProgress("submitted")).toEqual({ done: 1, total: 1, percent: 100, reviewNeeded: true });
    for (const status of ["approved", "resolved"]) {
      expect(hourlyProjectProgress(status)).toEqual({ done: 1, total: 1, percent: 100, reviewNeeded: false });
    }
  });
  it("accepts a rate from $4 with a client-set maximum and no budget ceiling", () => {
    expect(hourlyOfferError("20", "10")).toBeNull();
    expect(hourlyOfferError("3.99", "10")).toMatch(/at least \$4/);
    expect(hourlyOfferError("20", "")).toMatch(/maximum hours/);
    expect(hourlyOfferError("40", "10")).toBeNull();
    // No platform hours ceiling; budget has no platform ceiling either.
    expect(hourlyOfferError("5", "24")).toBeNull();
    expect(hourlyOfferError("5", "24.25")).toBeNull();
    expect(hourlyOfferError("4", "99.75")).toBeNull();
    expect(hourlyOfferError("4", "10000")).toBeNull();
  });
  it("never lets a worker report more than the client's maximum hours", () => {
    expect(reportedHoursError("10", 10, 20)).toBeNull();
    expect(reportedHoursError("1000", 1000, 40)).toBeNull();
    expect(reportedHoursError("1000.25", 1000, 40)).toMatch(/maximum of 1000 hours/);
    expect(reportedHoursError("10.25", 10, 20)).toMatch(/maximum of 10 hours/);
    expect(reportedHoursError("0", 10, 20)).toMatch(/hours you worked/);
  });
  it("accepts fractional worked hours to two decimals without quarter-hour restrictions", () => {
    for (const hours of ["1", "1.25", "1.5", "1.75", "1.26", "1.37"]) {
      expect(reportedHoursError(hours, 10, 20)).toBeNull();
    }
    expect(reportedHoursError("1.375", 10, 20)).toMatch(/no more than two decimals/);
    expect(reportedHoursError("10.01", 10, 20)).toMatch(/maximum of 10 hours/);
  });
  it("charges rate times the hours, to the cent", () => {
    expect(hourlyAmount(20, 7.5)).toBe(150);
    expect(hourlyAmount(12.5, 1.25)).toBe(15.63);
  });
  it("adds up the worker's timer, counting a running entry up to now", () => {
    const entries = [{ started_at: "2026-12-06T10:00:00Z", ended_at: "2026-12-06T11:30:00Z" }, { started_at: "2026-12-06T12:00:00Z", ended_at: null }];
    const seconds = trackedSeconds(entries, new Date("2026-12-06T12:15:00Z").getTime());
    expect(seconds).toBe(6300);
    expect(secondsToHours(seconds)).toBe(1.75);
    expect(formatDuration(seconds)).toBe("1h 45m 00s");
  });
  it("labels an hourly task by its rate and maximum", () => {
    expect(isHourly({ pricing_type: "fixed" })).toBe(false);
    expect(hourlyLabel({ pricing_type: "hourly", hourly_rate: 20, max_hours: 10 })).toBe("$20.00/hr · Up to 10 billable hours");
  });
});
