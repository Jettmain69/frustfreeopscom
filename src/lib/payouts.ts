import { supabase } from "@/integrations/supabase/client";
import { FunctionsHttpError } from "@supabase/supabase-js";

export async function whopPayoutSetup(userId: string, email: string, action: "start" | "status") {
  const { data, error } = await supabase.functions.invoke("create-whop-subaccount", { body: { user_id: userId, email, action, app_origin: window.location.origin } });
  if (error) {
    const details = error instanceof FunctionsHttpError ? await error.context.json().catch(() => null) : null;
    throw new Error(details?.error ?? "Payout verification could not be started. Please try again.");
  }
  return data as { url?: string; status: string; verified: boolean };
}

// Must match supabase/functions/_shared/whop-env.ts and public.whop_mode().
export const WHOP_MODE: "sandbox" | "live" = "live";

export function workerPayoutVerified(profile: { whop_account_id: string | null; whop_verification_status: string; identity_verification_status: string; whop_account_environment: string; whop_live_account_confirmed?: boolean } | null) {
  return profile?.whop_account_environment === WHOP_MODE && profile.whop_live_account_confirmed === true && Boolean(profile?.whop_account_id) && profile?.whop_verification_status === "approved" && profile?.identity_verification_status === "verified";
}

// Withdrawal states. The permitted moves between them live only in the database (payout_transition_allowed).
const PAYOUT_STATUS: Record<string, string> = { pending: 'Starting', processing: 'Processing', completed: 'Paid', failed: 'Failed · returned to wallet', reversal_pending: 'Returned by bank · recovering', recovered: 'Returned to wallet', manual_review: 'Under review' };
export const payoutStatusLabel = (status: string) => PAYOUT_STATUS[status] ?? status.replace(/_/g, ' ');

export const canReconcilePayouts = (teamRole: string | null) => teamRole === 'super_admin' || teamRole === 'finance';
export type ReconcileAction = 'restore_wallet' | 'confirm_paid' | 'mark_reviewed';
export const RECONCILE_ACTIONS: Record<ReconcileAction, { label: string; help: string }> = {
  restore_wallet: { label: 'Return to wallet', help: "Credits the amount back to the worker's wallet, once. Only choose this when the money is back in the platform's Whop balance or never left it." },
  confirm_paid: { label: 'Confirm as paid', help: 'The worker has the money (in their bank or their Whop balance). The wallet is not credited.' },
  mark_reviewed: { label: 'Mark as reviewed', help: 'Clears the review flag only. No balance changes.' },
};
/** Mirrors admin_reconcile_payout: a settled withdrawal can only be marked reviewed; an open one needs an outcome. */
export function reconcileActions(row: { status: string; wallet_restored_at: string | null }): ReconcileAction[] {
  if (row.wallet_restored_at || ['completed', 'failed', 'recovered'].includes(row.status)) return ['mark_reviewed'];
  return row.status === 'processing' ? ['restore_wallet', 'confirm_paid', 'mark_reviewed'] : ['restore_wallet', 'confirm_paid'];
}
export const RECONCILE_REASON_MIN = 10;
