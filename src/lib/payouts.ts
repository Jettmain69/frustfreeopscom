import { ACCOUNT_REFRESH_MS } from "./refresh";
import { supabase } from "@/integrations/supabase/client";
import { FunctionsHttpError } from "@supabase/supabase-js";
import { countryRule, type DocumentType, type Eligibility, type MethodSummary } from "./payout-country";

export type PayoutSetupResult = {
  url?: string; status: string; verified: boolean; eligibility: Eligibility; reasons: Eligibility[]; message: { title: string; body: string };
  documents: DocumentType[]; methods: MethodSummary | null; checked_at: string | null; method_saved: boolean; method_check?: "ok" | "unavailable";
};

/** `recheck` is the worker's "Try again": the server asks Whop anew, at most once a minute per country. */
export async function whopPayoutSetup(userId: string, email: string, action: "start" | "status", recheck = false) {
  const { data, error } = await supabase.functions.invoke("create-whop-subaccount", { body: { user_id: userId, email, action, recheck, app_origin: window.location.origin } });
  if (error) {
    const details = error instanceof FunctionsHttpError ? await error.context.json().catch(() => null) : null;
    throw new Error(details?.error ?? "Payout verification could not be started. Please try again.");
  }
  if (data?.pending) throw new Error(data.error);
  return data as PayoutSetupResult;
}

/** Opens account management only; never starts onboarding or a withdrawal. */
export async function manageWhopAccount(userId: string, email: string): Promise<{ url?: string; needs_setup?: boolean }> {
  const { data, error } = await supabase.functions.invoke('create-whop-subaccount', { body: { user_id: userId, email, action: 'manage', app_origin: window.location.origin } });
  if (error) {
    const details = error instanceof FunctionsHttpError ? await error.context.json().catch(() => null) : null;
    throw new Error(details?.error ?? 'Your Whop account could not be opened. Please try again.');
  }
  if (data?.error) throw new Error(data.error);
  if (data?.needs_setup === true) return { needs_setup: true };
  if (typeof data?.url !== 'string' || !data.url.startsWith('https://')) throw new Error('Whop did not return an account link. Please try again.');
  return { url: data.url };
}

// Must match supabase/functions/_shared/whop-env.ts and public.whop_mode().
export const WHOP_MODE: "sandbox" | "live" = "live";

type ApprovalFields = { whop_account_id: string | null; whop_verification_status: string; identity_verification_status: string; whop_account_environment: string; whop_live_account_confirmed?: boolean };
type PayoutFields = ApprovalFields & { paid_work_confirmed_until?: number; payout_account_state: string; payout_method_status: string | null; payout_check_started_at: string | null; country: string | null; state: string | null; payout_eligibility_status: string | null; payout_method_saved_at: string | null };

/** Whop approved this worker's account (public.worker_whop_approved). Enough to withdraw an existing balance. */
export function workerWhopApproved(profile: ApprovalFields | null) {
  return profile?.whop_account_environment === WHOP_MODE && profile.whop_live_account_confirmed === true && Boolean(profile.whop_account_id) && profile.whop_verification_status === "approved" && profile.identity_verification_status === "verified";
}

/**
 * Display-only setup state for reminders. It uses the saved provider evidence, not the
 * short-lived browser clearance, so a routine recheck cannot flash "Complete your profile".
 * Never use this to authorise work or withdrawals; those use workerPayoutVerified and the server.
 */
export function workerPayoutSetupComplete(profile: PayoutFields | null) {
  if (!profile || !workerWhopApproved(profile) || !profile.payout_method_saved_at || countryRule(profile.country, profile.state).length || profile.payout_eligibility_status !== "eligible") return false;
  // A provider recheck temporarily marks an already linked account as checking and clears method_status.
  if (profile.payout_account_state === "checking") return true;
  return profile.payout_account_state === "active" && ["created", "active"].includes(profile.payout_method_status ?? "");
}

/** May take new paid work: Whop approval, a supported country and a saved payout method. Mirrors public.worker_payout_verified, which decides. */
export function workerPayoutVerified(profile: PayoutFields | null) {
  if (!profile || !(Number(profile.paid_work_confirmed_until) > Date.now()) || profile.payout_account_state !== "active" || !["created", "active"].includes(profile.payout_method_status ?? "")) return false;
  const start = Date.parse(profile.payout_check_started_at ?? ""), saved = Date.parse(profile.payout_method_saved_at ?? ""), now = Date.now();
  return saved >= start && saved <= now && now - start < ACCOUNT_REFRESH_MS && workerPayoutSetupComplete(profile);
}

// Withdrawal states. The permitted moves between them live only in the database (payout_transition_allowed).
const PAYOUT_STATUS: Record<string, string> = { pending: 'Starting', processing: 'Processing', completed: 'Paid', failed: 'Failed · returned to wallet', reversal_pending: 'Returned by bank · recovering', recovered: 'Returned to wallet', manual_review: 'Under review' };
export const payoutStatusLabel = (status: string) => PAYOUT_STATUS[status] ?? status.replace(/_/g, ' ');

export const canReconcilePayouts = (teamRole: string | null) => teamRole === 'super_admin' || teamRole === 'finance';
export type ReconcileAction = 'restore_wallet' | 'confirm_paid' | 'mark_reviewed';
export const RECONCILE_ACTIONS: Record<ReconcileAction, { label: string; help: string }> = {
  restore_wallet: { label: 'Return to wallet', help: "Credits the amount back to the professional's wallet, once. Only choose this when the money is back in the platform's Whop balance or never left it." },
  confirm_paid: { label: 'Confirm as paid', help: 'The professional has the money (in their bank or their Whop balance). The wallet is not credited.' },
  mark_reviewed: { label: 'Mark as reviewed', help: 'Clears the review flag only. No balance changes.' },
};
/** Mirrors admin_reconcile_payout: a settled withdrawal can only be marked reviewed; an open one needs an outcome. */
export function reconcileActions(row: { status: string; wallet_restored_at: string | null }): ReconcileAction[] {
  if (row.wallet_restored_at || ['completed', 'failed', 'recovered'].includes(row.status)) return ['mark_reviewed'];
  return row.status === 'processing' ? ['restore_wallet', 'confirm_paid', 'mark_reviewed'] : ['restore_wallet', 'confirm_paid'];
}
export const RECONCILE_REASON_MIN = 10;
