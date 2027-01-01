import { memberRoleLabel, professionalWording } from './member-wording';

// Turns a stored admin activity record into plain-English lines for the Activity Log.
const HIDDEN = new Set(["id", "created_at", "updated_at", "operation"]);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/;
const MONEY = /(amount|price|fee|balance|total|spent|earnings)/;

export const activityLabel = (key: string) => {
  const words = professionalWording(key.replace(/_/g, " ").replace(/\bwhop\b/g, "Whop").replace(/\bid\b/g, "reference").trim());
  return words.charAt(0).toUpperCase() + words.slice(1);
};

export function activityValue(key: string, value: unknown): string {
  if (value === null || value === undefined || value === "") return "nothing";
  if (typeof value === "boolean") return value ? "yes" : "no";
  if (typeof value === "number") return MONEY.test(key) ? `$${value.toFixed(2)}` : String(value);
  if (typeof value === "string") {
    if (UUID.test(value)) return `record ending in ${value.slice(-6)}`;
    if (ISO.test(value)) return new Date(value).toLocaleString();
    if (/^(role|main_role|active_role|proposer_role|target_role)$/.test(key)) return memberRoleLabel(value);
    return value.replace(/_/g, " ");
  }
  if (Array.isArray(value)) return value.length ? value.map(v => activityValue(key, v)).join(", ") : "nothing";
  return "updated details";
}

type Change = { before?: unknown; after?: unknown };
const empty = (v: unknown) => v === null || v === undefined || v === "";

export function describeActivity(details: unknown): string[] {
  if (!details || typeof details !== "object") return ["No extra details were recorded."];
  const d = details as Record<string, unknown>;
  const changes = d.changes as Record<string, Change> | undefined;
  if (!changes || typeof changes !== "object") {
    const lines = Object.entries(d).filter(([k]) => !HIDDEN.has(k)).map(([k, v]) => `${activityLabel(k)}: ${activityValue(k, v)}`);
    return lines.length ? lines : ["No extra details were recorded."];
  }
  const op = String(d.operation ?? "UPDATE");
  const lines: string[] = [op === "INSERT" ? "A new record was created with:" : op === "DELETE" ? "A record was removed. It had:" : "These details were changed:"];
  for (const [key, c] of Object.entries(changes)) {
    if (HIDDEN.has(key) || (empty(c?.before) && empty(c?.after))) continue;
    const label = activityLabel(key);
    if (op === "INSERT") lines.push(`${label}: ${activityValue(key, c.after)}`);
    else if (op === "DELETE") lines.push(`${label}: ${activityValue(key, c.before)}`);
    else if (empty(c.before)) lines.push(`${label} was set to ${activityValue(key, c.after)}`);
    else if (empty(c.after)) lines.push(`${label} was cleared (it was ${activityValue(key, c.before)})`);
    else lines.push(`${label} changed from ${activityValue(key, c.before)} to ${activityValue(key, c.after)}`);
  }
  return lines.length > 1 ? lines : ["No extra details were recorded."];
}
