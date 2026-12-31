import { Link } from "react-router-dom";
import { Landmark } from "lucide-react";
import { useAuth } from "@/contexts/auth-context";
import { usePayoutGate } from "@/hooks/use-payout-gate";
import { workerPayoutSetupComplete } from "@/lib/payouts";
import { ELIGIBILITY_MESSAGES, isRestricted } from "@/lib/payout-country";
import { Button } from "@/components/ui/button";

/** Reminder for a worker who cannot take paid work yet: payout details are missing, or the country is not supported. Shows nothing for clients and verified workers. */
export function PayoutSetupNotice() {
  const { role, profile } = useAuth();
  const { eligibility } = usePayoutGate();
  if (role !== "worker" || !profile || workerPayoutSetupComplete(profile)) return null;
  const blocked = eligibility && isRestricted(eligibility) ? ELIGIBILITY_MESSAGES[eligibility] : null;
  return (
    <div role="status" className="mb-6 flex flex-wrap items-center justify-between gap-4 rounded-lg border border-primary/40 bg-primary/5 p-4 sm:p-5">
      <div className="flex min-w-0 items-start gap-3">
        <Landmark className="mt-0.5 h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
        <div className="min-w-0">
          <p className="text-sm font-semibold">{blocked ? blocked.title : "Complete your profile"}</p>
          <p className="mt-1 text-sm text-muted-foreground">{blocked ? blocked.body : "Add your payout details and a payout method so you can receive funds. You can browse tasks now; you need this to take one."}</p>
        </div>
      </div>
      <Button asChild size="sm" variant={blocked ? "outline" : "default"}><Link to="/payout-setup">{blocked ? "See details" : "Add payout details"}</Link></Button>
    </div>
  );
}
