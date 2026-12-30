import { useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "@/contexts/auth-context";
import { toast } from "@/hooks/use-toast";
import { payoutPopupText, profileEligibility } from "@/lib/payout-country";
import { workerPayoutVerified } from "@/lib/payouts";

/**
 * Workers browse freely; taking a task needs payout details in a supported country. Call requirePayout() before an "I am interested" action:
 * it returns true for a worker who may take paid work, otherwise shows the pop-up and opens payout setup. The server checks again.
 */
export function usePayoutGate() {
  const { profile } = useAuth();
  const navigate = useNavigate();
  const verified = workerPayoutVerified(profile);
  const eligibility = profileEligibility(profile);
  /** The pop-up shown when a worker is sent to payout setup. */
  const payoutPopup = useCallback(() => { toast(payoutPopupText(eligibility)); }, [eligibility]);
  const requirePayout = useCallback(() => {
    if (workerPayoutVerified(profile)) return true;
    payoutPopup();
    navigate("/payout-setup");
    return false;
  }, [profile, navigate, payoutPopup]);
  return { verified, eligibility, payoutPopup, requirePayout };
}
