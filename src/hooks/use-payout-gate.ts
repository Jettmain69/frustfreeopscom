import { useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "@/contexts/auth-context";
import { toast } from "@/hooks/use-toast";
import { workerPayoutVerified } from "@/lib/payouts";

/** The pop-up shown when a worker is sent to link their bank account. */
export const payoutPopup = () => toast({ title: "Complete your profile", description: "Add your payout details and link your bank account to receive funds. Then you can send your interest." });

/**
 * Workers browse freely; taking a task needs payout details. Call requirePayout() before an "I am interested" action:
 * it returns true for a verified worker, otherwise shows the pop-up and opens payout setup. The server checks again.
 */
export function usePayoutGate() {
  const { profile } = useAuth();
  const navigate = useNavigate();
  const verified = workerPayoutVerified(profile);
  const requirePayout = useCallback(() => {
    if (verified) return true;
    payoutPopup();
    navigate("/payout-setup");
    return false;
  }, [verified, navigate]);
  return { verified, requirePayout };
}
