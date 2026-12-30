// Payout country rules for the screens. The rules live once, in the file the server uses.
import { countryRule, ELIGIBILITY, ELIGIBILITY_MESSAGES, isRestricted, type Eligibility, type MethodSummary } from "../../supabase/functions/_shared/whop-country-eligibility";

export { acceptedDocuments, countryRule, DOCUMENT_LABELS, ELIGIBILITY_MESSAGES, isRestricted } from "../../supabase/functions/_shared/whop-country-eligibility";
export type { DocumentType, Eligibility, MethodSummary } from "../../supabase/functions/_shared/whop-country-eligibility";

/** What a worker's account says before the server answers: the fixed rules, then the last saved result. */
export function profileEligibility(profile: { country: string | null; state: string | null; payout_eligibility_status: string | null } | null): Eligibility | null {
  if (!profile) return null;
  const [rule] = countryRule(profile.country, profile.state);
  return rule ?? ELIGIBILITY.find(e => e === profile.payout_eligibility_status) ?? null;
}

/** Sign-up notice for a freelancer. Fixed rules only, and never a reason to stop the sign-up. Waits for the region in Ukraine. */
export function signupPayoutNotice(role: string | null, country: string, state: string): string | null {
  if (role !== "worker" || !country) return null;
  const [rule] = countryRule(country, state);
  if (!rule || rule === "region_needed" || rule === "country_missing") return null;
  return `Whop, our payout provider, does not currently support paid freelance work in your ${rule === "region_restricted" ? "region" : "country"}. You can still create an account and browse tasks.`;
}

const KINDS: Record<string, string> = { mobile_wallet: "mobile wallet", cryptocurrency: "cryptocurrency", cash_pickup: "cash pick-up", home_delivery: "home delivery", card: "card", check: "cheque", bill: "bill payment" };
/** How Whop can pay the worker. Names bank transfer only when Whop lists it. */
export function payoutWays(methods: MethodSummary): string {
  const others = Object.keys(methods.delivery_types).filter(k => k !== "bank_deposit").map(k => KINDS[k] ?? k.replace(/_/g, " ")).sort();
  const list = others.length > 1 ? `${others.slice(0, -1).join(", ")} and ${others[others.length - 1]}` : others[0];
  if (methods.has_bank) return others.length ? `Bank transfer is available in your country. Whop also lists ${list}.` : "Bank transfer is available in your country.";
  return `Bank transfer is not available in your country. Whop lists ${list} instead.`;
}

/** The pop-up for a worker who cannot send interest yet. */
export function payoutPopupText(eligibility: Eligibility | null) {
  if (eligibility && (isRestricted(eligibility) || eligibility === "country_missing")) return { title: ELIGIBILITY_MESSAGES[eligibility].title, description: "Your payout details page explains why." };
  return { title: "Complete your profile", description: "Add your payout details and link a payout method to receive funds. Then you can send your interest." };
}
