// Founding Members campaign and homepage community totals: wording and routing rules only.
// The numbers and every award come from the server (community_stats, founding_status); nothing here counts or grants.
export type FoundingRole = "client" | "worker";
export type Campaign = { active: boolean; client_cap: number; worker_cap: number; client_awarded: number; worker_awarded: number };
export type CommunityStats = { clients: number; freelancers: number; projects: number; campaign: Campaign };
export type FoundingStatus = { member: boolean; role: FoundingRole | null; awarded_at: string | null; missing: string[]; eligible: boolean; role_full: boolean; active: boolean };

export const formatCount = (n: number) => new Intl.NumberFormat("en-GB").format(Math.max(0, Math.round(n)));

/** Where the campaign stands. `open` is false once it is switched off, marked complete, or both allocations are filled. */
export function campaignView(c: Campaign | undefined) {
  const total = (c?.client_cap ?? 0) + (c?.worker_cap ?? 0);
  const clientLeft = Math.max(0, (c?.client_cap ?? 0) - (c?.client_awarded ?? 0)), workerLeft = Math.max(0, (c?.worker_cap ?? 0) - (c?.worker_awarded ?? 0));
  const open = Boolean(c?.active) && clientLeft + workerLeft > 0;
  const awarded = total - clientLeft - workerLeft;
  // When one category is gone, say so before anyone registers expecting it.
  const openRole: FoundingRole | null = !open ? null : clientLeft === 0 ? "worker" : workerLeft === 0 ? "client" : null;
  const note = openRole === "worker" ? "Client founding memberships are fully claimed. Freelancer memberships are still available."
    : openRole === "client" ? "Freelancer founding memberships are fully claimed. Client memberships are still available." : null;
  return { open, total, awarded, remaining: clientLeft + workerLeft, clientLeft, workerLeft, openRole, note, percent: total ? Math.min(100, (awarded / total) * 100) : 0 };
}

export const sectionCopy = (open: boolean, total: number) => open
  ? { lead: "Join Our First ", accent: `${formatCount(total)} Members`, sub: "Join early and help shape the future of FrustFreeOps." }
  : { lead: "Our Growing ", accent: "Community", sub: "Connecting clients and freelancers around the world." };

type FoundingCta = { label: string; to: string | null; arrow: boolean };
/** The one button under the counters. `to: null` is a statement, not a link. */
export function foundingCta(view: ReturnType<typeof campaignView>, signedIn: boolean, status: FoundingStatus | null | undefined): FoundingCta {
  if (!signedIn) return view.open
    ? { label: "Become a Founding Member", to: view.openRole ? `/auth?mode=signup&role=${view.openRole}` : "/auth?mode=signup", arrow: true }
    : { label: "Join FrustFreeOps", to: "/auth?mode=signup", arrow: true };
  if (status?.member) return { label: "You're a Founding Member", to: null, arrow: false };
  if (view.open && status && status.missing.length > 0 && !status.role_full) return { label: "Complete Your Profile", to: "/dashboard", arrow: true };
  return { label: "Open your dashboard", to: "/dashboard", arrow: true };
}

/** Clients and Freelancers counters: registration for visitors, the member's own workspace once signed in. */
export const counterLink = (role: FoundingRole, signedIn: boolean) => signedIn ? "/dashboard" : `/auth?mode=signup&role=${role}`;

export const FOUNDING_BADGE_NOTE = "One of the first members of FrustFreeOps. A recognition badge only: it does not verify identity or skills, and it carries no plan, payment or ownership rights.";
