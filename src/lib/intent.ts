/**
 * What a visitor meant to do before registering, kept in this browser only so it survives sign-up, email
 * confirmation and sign-in. It never holds a URL: after sign-in the member is sent to one of a few fixed pages built here.
 */
import { TASK_CATEGORIES } from "@/lib/tasks";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const isCategory = (v: unknown): v is string => typeof v === "string" && (TASK_CATEGORIES as readonly string[]).includes(v);
export const publicCategory = (v: string | null | undefined) => (isCategory(v) ? v : "");

export type IntentRole = "client" | "worker";
export type Intent = { role: IntentRole; task?: string; country?: string; category?: string; draft?: boolean; resumed?: boolean; at: number };
export const INTENT_KEY = "ffo-intent", INTENT_TTL_MS = 7 * 24 * 3600_000, PLAIN_INTENT_MS = 2 * 3600_000;

/** Only known fields with valid values survive; anything else (including any URL) is dropped. */
export const parseIntent = (raw: unknown, now = Date.now()): Intent | null => {
  let v = raw;
  if (typeof v === "string") { try { v = JSON.parse(v); } catch { return null; } }
  if (!v || typeof v !== "object") return null;
  const o = v as Record<string, unknown>;
  if (o.role !== "client" && o.role !== "worker") return null;
  if (typeof o.at !== "number" || !Number.isFinite(o.at) || o.at > now + 60_000 || now - o.at > INTENT_TTL_MS) return null;
  const intent: Intent = { role: o.role, at: o.at };
  if (typeof o.task === "string" && UUID.test(o.task) && o.role === "worker") intent.task = o.task.toLowerCase();
  if (typeof o.country === "string" && /^[A-Za-z]{2}$/.test(o.country)) intent.country = o.country.toUpperCase();
  if (isCategory(o.category)) intent.category = o.category;
  if (o.draft === true && o.role === "client") intent.draft = true;
  if (o.resumed === true) intent.resumed = true;
  return intent;
};

/**
 * Where a signed-in member continues, once. Null when the member's role cannot do what was intended, when the
 * return already happened, or when a plain "Post a Task / Find Work" click is more than two hours old.
 */
export const intentDestination = (intent: Intent | null, role: string | null | undefined, now = Date.now()): string | null => {
  if (!intent || intent.resumed || intent.role !== role) return null;
  if (!intent.task && !intent.draft && now - intent.at > PLAIN_INTENT_MS) return null;
  if (intent.role === "worker") {
    if (intent.task) return `/connecting?public=${intent.task}`;
    const q = new URLSearchParams();
    if (intent.country) q.set("in", intent.country);
    if (intent.category) q.set("category", intent.category);
    return `/connecting${q.size ? `?${q}` : ""}`;
  }
  return intent.draft ? "/dashboard?new=1&draft=explore" : "/dashboard?new=1";
};

const store = () => { try { return window.localStorage; } catch { return null; } };
export const saveIntent = (intent: Omit<Intent, "at" | "resumed">) => { const clean = parseIntent({ ...intent, at: Date.now() }); if (clean) store()?.setItem(INTENT_KEY, JSON.stringify(clean)); };
export const loadIntent = (): Intent | null => { const s = store(); const intent = parseIntent(s?.getItem(INTENT_KEY) ?? null); if (!intent) s?.removeItem(INTENT_KEY); return intent; };
export const clearIntent = () => store()?.removeItem(INTENT_KEY);
/** After the automatic return the chosen task is kept only for a "continue" link; nothing redirects again. */
export const markIntentResumed = () => { const intent = loadIntent(); if (intent && !intent.resumed) store()?.setItem(INTENT_KEY, JSON.stringify({ ...intent, resumed: true })); };

/* ---------- Temporary task draft (text only, this browser only, 24 hours) ---------- */
export type TaskDraft = { title: string; description: string; budget: string; deadline: string; at: number };
export const DRAFT_KEY = "ffo-explore-draft", DRAFT_TTL_MS = 24 * 3600_000;
export const parseDraft = (raw: unknown, now = Date.now()): TaskDraft | null => {
  let v = raw;
  if (typeof v === "string") { try { v = JSON.parse(v); } catch { return null; } }
  if (!v || typeof v !== "object") return null;
  const o = v as Record<string, unknown>, text = (x: unknown, max: number) => (typeof x === "string" ? x.trim().slice(0, max) : "");
  if (typeof o.at !== "number" || o.at > now + 60_000 || now - o.at > DRAFT_TTL_MS) return null;
  const budget = text(o.budget, 12), deadline = text(o.deadline, 10);
  const draft: TaskDraft = { title: text(o.title, 140), description: text(o.description, 2000), budget: /^\d{1,7}(\.\d{1,2})?$/.test(budget) ? budget : "", deadline: /^\d{4}-\d{2}-\d{2}$/.test(deadline) ? deadline : "", at: o.at };
  return draft.title || draft.description || draft.budget || draft.deadline ? draft : null;
};
export const saveDraft = (d: Omit<TaskDraft, "at">) => { const clean = parseDraft({ ...d, at: Date.now() }); if (clean) store()?.setItem(DRAFT_KEY, JSON.stringify(clean)); else store()?.removeItem(DRAFT_KEY); return Boolean(clean); };
export const loadDraft = (): TaskDraft | null => { const s = store(); const d = parseDraft(s?.getItem(DRAFT_KEY) ?? null); if (!d) s?.removeItem(DRAFT_KEY); return d; };
export const clearDraft = () => store()?.removeItem(DRAFT_KEY);

/* ---------- Sharing ---------- */
export const publicTaskPath = (id: string) => `/explore/task/${id}`;
export const journeyPath = (id: string) => `/explore/journey/${id}`;
export const linkedInShareUrl = (url: string) => `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(url)}`;
