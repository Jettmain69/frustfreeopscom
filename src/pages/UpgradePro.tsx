import { Link } from "react-router-dom";
import { Sparkles } from "lucide-react";
import { AppLayout } from "@/components/app/AppLayout";
import { ClientPlanComparison } from "@/components/PlansOutline";
import { ProUpgradeButton } from "@/components/ProUpgradeButton";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/contexts/auth-context";
import { PRO_PRICE_LABEL } from "@/lib/plans";
import { PRO_CHECKOUT_URL, proBenefits } from "@/lib/pro-upsell";

/** The one place for the Free vs Pro comparison and the Go Pro button, opened from the profile menu. */
const UpgradePro = () => {
  const { profile, role } = useAuth();
  const pro = profile?.plan === "pro";
  const offered = !role || proBenefits(role).length > 0;
  return <AppLayout eyebrow="Plans" title="Upgrade to Pro" description="Compare the Free and Pro plans for clients and upgrade when you are ready.">
    <section aria-labelledby="go-pro-heading" className="flex flex-col gap-4 rounded-lg border border-primary/30 bg-primary/5 p-5 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex min-w-0 items-start gap-3">
        <Sparkles className="mt-1 h-6 w-6 shrink-0 text-primary" aria-hidden="true" />
        <div className="min-w-0">
          <h2 id="go-pro-heading" className="flex flex-wrap items-center gap-2 text-xl font-semibold">Client Pro<Badge variant={pro ? "default" : "outline"}>{pro ? "Your plan" : "You are on Free"}</Badge></h2>
          <p className="mt-1 text-sm text-muted-foreground">{pro ? "You already have Pro. Manage or cancel it in Settings." : offered ? `Client Pro is ${PRO_PRICE_LABEL}.` : "Everything workers can use today is included on the Free plan. Switch to your client account to upgrade."}</p>
          {!pro && offered && !PRO_CHECKOUT_URL && <p className="mt-1 text-sm text-muted-foreground">Subscription checkout is not available yet.</p>}
        </div>
      </div>
      {pro ? <Button asChild variant="outline" className="shrink-0"><Link to="/settings#plan">Manage subscription</Link></Button> : offered && <div className="shrink-0"><ProUpgradeButton /></div>}
    </section>
    <h2 className="mt-10 text-xl font-semibold">Compare Free and Pro</h2>
    <ClientPlanComparison className="mt-4" />
  </AppLayout>;
};
export default UpgradePro;
