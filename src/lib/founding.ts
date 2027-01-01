// Founding Members campaign and homepage community totals: wording and routing rules only.
// The numbers and every award come from the server (community_stats, founding_status); nothing here counts or grants.
export type FoundingRole = "client" | "worker";
export type Campaign = { active: boolean; client_cap: number; worker_cap: number; client_awarded: number; worker_awarded: number };
export type CommunityStats = { clients: number; freelancers: number; projects: number; campaign: Campaign };
export type MembershipStatus = "active" | "suspended" | "revoked";
export type EarlyFeature = { key: string; name: string; description: string };
/** The signed-in member's own standing (founding_status). `code` and the card exist only while the membership is not removed. */
export type FoundingStatus = { member: boolean; role: FoundingRole | null; awarded_at: string | null; missing: string[]; eligible: boolean; role_full: boolean; active: boolean;
  status?: MembershipStatus | null; code?: string | null; name?: string | null; celebrated?: boolean; notice_read?: boolean; notice_cleared?: boolean; features?: EarlyFeature[] };

export const formatCount = (n: number) => new Intl.NumberFormat("en-GB").format(Math.max(0, Math.round(n)));

/** Where the campaign stands. `open` is false once it is switched off, marked complete, or both allocations are filled. */
export function campaignView(c: Campaign | undefined) {
  const total = (c?.client_cap ?? 0) + (c?.worker_cap ?? 0);
  const clientLeft = Math.max(0, (c?.client_cap ?? 0) - (c?.client_awarded ?? 0)), workerLeft = Math.max(0, (c?.worker_cap ?? 0) - (c?.worker_awarded ?? 0));
  const open = Boolean(c?.active) && clientLeft + workerLeft > 0;
  const awarded = total - clientLeft - workerLeft;
  // When one category is gone, say so before anyone registers expecting it.
  const openRole: FoundingRole | null = !open ? null : clientLeft === 0 ? "worker" : workerLeft === 0 ? "client" : null;
  const note = openRole === "worker" ? "Client founding memberships are fully claimed. Professional memberships are still available."
    : openRole === "client" ? "Professional founding memberships are fully claimed. Client memberships are still available." : null;
  return { open, total, awarded, remaining: clientLeft + workerLeft, clientLeft, workerLeft, clientCap: c?.client_cap ?? 0, workerCap: c?.worker_cap ?? 0, openRole, note, percent: total ? Math.min(100, (awarded / total) * 100) : 0 };
}

/** Shown once the programme is complete or switched off: the community wording with the live counters. */
export const COMMUNITY_COPY = { lead: "Our Growing ", accent: "Community", sub: "Connecting clients and professionals around the world." };

type FoundingCta = { label: string; to: string | null; arrow: boolean };
/** The one button under the community counters (programme complete or off). `to: null` is a statement, not a link. */
export function foundingCta(signedIn: boolean, status: FoundingStatus | null | undefined): FoundingCta {
  if (!signedIn) return { label: "Join FrustFreeOps", to: "/auth?mode=signup", arrow: true };
  if (status?.member) return { label: "You're a Founding Member", to: null, arrow: false };
  return { label: "Open your dashboard", to: "/dashboard", arrow: true };
}

/** Clients and Freelancers counters: registration for visitors, the member's own workspace once signed in. */
export const counterLink = (role: FoundingRole, signedIn: boolean) => signedIn ? "/dashboard" : `/auth?mode=signup&role=${role}`;

export const FOUNDING_BADGE_NOTE = "One of the first 1,000 members of FrustFreeOps.";

// ---- FrustFreeOps Founding 1,000: wording and display rules. Numbers, names and awards always come from the server. ----
export const PROGRAMME_NAME = "FrustFreeOps Founding 1,000";
export const MEMBERSHIP_PATH = "/settings#founding-membership";
export const ROLE_LABEL: Record<FoundingRole, string> = { client: "CLIENT", worker: "PROFESSIONAL" };
/** A visitor's preview never shows a real number: no place is reserved by looking. */
export const previewCode = (role: FoundingRole) => (role === "client" ? "FFO-C-XXXX" : "FFO-F-XXXX");
export const monthYear = (iso: string) => new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(iso));
export const BENEFITS = ["Personalised digital membership card", "Permanent Founding Member badge", "Unique membership number", "Early access to selected features"];
export const BENEFITS_NOTE = "A recognition of your place in the first FrustFreeOps community.";
export const QUALIFY_STEPS = ["Create your free account.", "Verify your email and complete your profile.", "Receive your Founding Member card if a place is available for your role."];
export const QUALIFY_NOTES = [
  "Founding membership is limited to the first 500 eligible clients and 500 eligible professionals. Membership is awarded automatically once the requirements are completed.",
  "Founding membership is a recognition programme. It does not provide company ownership, paid subscription benefits or guaranteed work.",
];
export const SHARE_TEXT = "I'm proud to be one of the first 1,000 members of FrustFreeOps.\n\nConnecting Intent with Impact.\n\nDiscover FrustFreeOps at https://frustfreeops.com";
export const SHARE_URL = "https://frustfreeops.com";
export const STATUS_LABEL: Record<MembershipStatus, string> = { active: "Active", suspended: "Suspended", revoked: "Removed" };

export type CardDetails = { name: string; role: FoundingRole; code: string; since: string | null; preview: boolean };
/** What the card shows: the member's own record, or a clearly labelled preview for everyone else. */
export function cardDetails(status: FoundingStatus | null | undefined, previewRole: FoundingRole): CardDetails {
  if (status?.code && status.role && status.awarded_at && status.status !== "revoked")
    return { name: status.name?.trim() || "Founding Member", role: status.role, code: status.code, since: monthYear(status.awarded_at), preview: false };
  return { name: "Your Name", role: previewRole, code: previewCode(previewRole), since: null, preview: true };
}

export const joinCta = (role: FoundingRole) => ({ label: role === "client" ? "Join as a Client" : "Join as a Professional", to: `/auth?mode=signup&role=${role}` });
export const roleFullNote = (role: FoundingRole) => `All founding ${role === "client" ? "client" : "professional"} memberships have been awarded.`;
/** Genuine availability for one role; never a number that suggests a full role can still be joined. */
export function roleAvailability(view: ReturnType<typeof campaignView>, role: FoundingRole) {
  const left = role === "client" ? view.clientLeft : view.workerLeft, cap = role === "client" ? view.clientCap : view.workerCap;
  return left === 0 ? roleFullNote(role) : `${formatCount(left)} of ${formatCount(cap)} ${role === "client" ? "client" : "professional"} memberships available`;
}
/** How much the homepage says about progress: nothing below 25 awards (no zero counters), a progress line from 25, community totals from 100. */
export const homepageStage = (awarded: number): "card" | "progress" | "stats" => (awarded >= 100 ? "stats" : awarded >= 25 ? "progress" : "card");

/** The homepage button for someone already signed in. */
export function memberAction(status: FoundingStatus | null | undefined): { label: string; to: string } {
  if (status?.code && status.status !== "revoked") return { label: "View My Card", to: MEMBERSHIP_PATH };
  if (status && status.active && status.missing.length > 0 && !status.role_full) return { label: "Complete Your Profile", to: "/dashboard" };
  return { label: "Open your dashboard", to: "/dashboard" };
}

/** Laurel leaves on a 48-unit square, shared by the on-screen card, the badge and the downloaded image. */
export const LAUREL_LEAVES = [0, 1, 2, 3, 4, 5].flatMap(i => {
  const a = ((118 + i * 25) * Math.PI) / 180, x = 24 + 16 * Math.cos(a), y = 23 + 16 * Math.sin(a), tilt = (a * 180) / Math.PI + 58;
  return [{ x, y, rotate: tilt }, { x: 48 - x, y, rotate: 180 - tilt }];
});
