import { Link } from "react-router-dom";
import { Landmark } from "lucide-react";
import { useAuth } from "@/contexts/auth-context";
import { usePayoutGate } from "@/hooks/use-payout-gate";
import { Button } from "@/components/ui/button";

/** Reminder for a worker who has not linked a bank account yet. Shows nothing for clients and verified workers. */
export function PayoutSetupNotice() {
  const { role, profile } = useAuth();
  const { verified } = usePayoutGate();
  if (role !== "worker" || !profile || verified) return null;
  return (
    <div role="status" className="mb-6 flex flex-wrap items-center justify-between gap-4 rounded-lg border border-primary/40 bg-primary/5 p-4 sm:p-5">
      <div className="flex min-w-0 items-start gap-3">
        <Landmark className="mt-0.5 h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
        <div className="min-w-0">
          <p className="text-sm font-semibold">Complete your profile</p>
          <p className="mt-1 text-sm text-muted-foreground">Add your payout details and link your bank account so you can receive funds. You can browse tasks now; you need this to take one.</p>
        </div>
      </div>
      <Button asChild size="sm"><Link to="/payout-setup">Add payout details</Link></Button>
    </div>
  );
}
