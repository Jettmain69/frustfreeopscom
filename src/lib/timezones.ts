/** Every timezone the browser knows (IANA names), with UTC first and the given current value always included. */
export function allTimeZones(current?: string): string[] {
  const supported = (Intl as { supportedValuesOf?: (key: string) => string[] }).supportedValuesOf?.("timeZone") ?? [];
  return Array.from(new Set(["UTC", ...(current ? [current] : []), ...supported]));
}

/** "GMT+5:30" for a zone at the given moment; empty when the zone is unknown. */
export function zoneOffset(timeZone: string, at = new Date()): string {
  try {
    return new Intl.DateTimeFormat("en-GB", { timeZone, timeZoneName: "shortOffset" }).formatToParts(at).find(p => p.type === "timeZoneName")?.value ?? "";
  } catch { return ""; }
}

/** "Asia/Kolkata" reads as "Asia / Kolkata (GMT+5:30)". */
export const zoneLabel = (timeZone: string) => { const offset = zoneOffset(timeZone); return `${timeZone.replace(/_/g, " ").replace(/\//g, " / ")}${offset ? ` (${offset})` : ""}`; };
