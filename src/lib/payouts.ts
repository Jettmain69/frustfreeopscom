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

export function workerPayoutVerified(profile: { whop_account_id: string | null; whop_verification_status: string; identity_verification_status: string; whop_account_environment: string } | null) {
  return profile?.whop_account_environment === "live" && Boolean(profile?.whop_account_id) && profile?.whop_verification_status === "approved" && profile?.identity_verification_status === "verified";
}
