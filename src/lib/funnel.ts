import { supabase } from "@/integrations/supabase/client";

/** Registration-funnel events a browser may report. The server keeps its own copy of this list and ignores anything else. */
export type FunnelEvent = "homepage_view" | "globe_loaded" | "globe_interaction" | "country_selected" | "task_preview_opened" | "sample_journey_started"
  | "sample_journey_completed" | "post_task_cta_clicked" | "find_work_cta_clicked" | "interest_cta_clicked" | "registration_started";
const VISITOR_KEY = "ffo-visitor", SENT_KEY = "ffo-funnel-sent", SOURCE_KEY = "ffo-source";
const LABEL = /^[a-z0-9_.-]{1,40}$/;
export const campaignLabel = (v: string | null | undefined) => { const s = v?.trim().toLowerCase() ?? ""; return LABEL.test(s) ? s : null; };
/** Visitors who ask not to be tracked (Global Privacy Control or Do Not Track) are never counted. */
export const trackingAllowed = () => { const n = navigator as Navigator & { globalPrivacyControl?: boolean }; return !n.globalPrivacyControl && n.doNotTrack !== "1"; };

/** Remembers the campaign labels of the first visit in this tab. Only short label values are kept; nothing else from the address. */
export const captureAttribution = (search: string) => {
  try {
    if (sessionStorage.getItem(SOURCE_KEY)) return;
    const q = new URLSearchParams(search), source = campaignLabel(q.get("utm_source")), campaign = campaignLabel(q.get("utm_campaign"));
    if (source || campaign) sessionStorage.setItem(SOURCE_KEY, JSON.stringify({ source, campaign }));
  } catch { /* storage unavailable */ }
};

/**
 * Reports one funnel step. Each step is sent once per browser, and the server also keeps one row per visitor and step.
 * Only the step name, a random visitor number, the role and campaign labels are sent: never task text, amounts or personal details.
 */
export const track = (name: FunnelEvent, role?: "client" | "worker") => {
  try {
    if (!trackingAllowed()) return;
    const sent: string[] = JSON.parse(localStorage.getItem(SENT_KEY) ?? "[]");
    if (sent.includes(name)) return;
    let visitor = localStorage.getItem(VISITOR_KEY);
    if (!visitor) { visitor = crypto.randomUUID(); localStorage.setItem(VISITOR_KEY, visitor); }
    localStorage.setItem(SENT_KEY, JSON.stringify([...sent, name]));
    const from = JSON.parse(sessionStorage.getItem(SOURCE_KEY) ?? "{}") as { source?: string | null; campaign?: string | null };
    // The request only leaves when .then() is called.
    void supabase.rpc("track_funnel_event", { _name: name, _visitor: visitor, _role: role ?? null, _source: from.source ?? null, _campaign: from.campaign ?? null }).then(() => undefined, () => undefined);
  } catch { /* never let reporting break a page */ }
};
