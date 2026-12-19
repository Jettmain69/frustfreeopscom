/** The Christmas decorations (jingle bells and Santa hat) run from 1 December 2026 and end exactly at 00:00 IST on 1 January 2027. */
export const FESTIVE_START = Date.parse("2026-12-01T00:00:00+05:30");
export const FESTIVE_END = Date.parse("2027-01-01T00:00:00+05:30");
/** True only inside that window, whatever the visitor's own time zone. */
export const isFestiveSeason = (now: Date = new Date()): boolean => now.getTime() >= FESTIVE_START && now.getTime() < FESTIVE_END;
