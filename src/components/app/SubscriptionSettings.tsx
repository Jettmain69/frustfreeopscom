import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { LoaderCircle } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/auth-context";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { PRO_PRICE_LABEL } from "@/lib/plans";
import { ClientPlanComparison, PlansOutline } from "@/components/PlansOutline";
import { ProUpgradeButton } from "@/components/ProUpgradeButton";
import { proBenefits, PRO_CHECKOUT_URL } from "@/lib/pro-upsell";

type Subscription = { plan: "free" | "pro"; billed: boolean; status?: string; cancel_at_period_end?: boolean; period_end?: string | null };
const day = (v?: string | null) => v ? new Date(v).toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" }) : null;

async function call(action: "status" | "cancel") {
  const { data, error } = await supabase.functions.invoke<Subscription & { error?: string }>("manage-subscription", { body: { action } });
  if (error || !data || data.error) throw new Error(typeof data?.error === "string" ? data.error : "Your subscription could not be reached. Please try again.");
  return data as Subscription;
}

export function SubscriptionSettings() {
  const { user, profile, role } = useAuth();
  const queryClient = useQueryClient();
  const [confirm, setConfirm] = useState(false);
  const pro = profile?.plan === "pro";
  const key = ["subscription", user?.id];
  const { data, isLoading, error } = useQuery({ queryKey: key, enabled: Boolean(user) && pro, queryFn: () => call("status") });
  const cancel = useMutation({
    mutationFn: () => call("cancel"),
    onSuccess: (next) => { queryClient.setQueryData(key, next); toast.success("Your subscription is cancelled. Pro stays on until the end of the period you paid for."); },
    onError: (e: Error) => toast.error(e.message),
  });
  const ending = Boolean(data?.cancel_at_period_end);
  const until = day(data?.period_end);
  const status = !pro ? "No active subscription" : isLoading ? "Checking…" : error ? "Active" : !data?.billed ? "Active · complimentary" : ending ? "Cancelled · ends soon" : data.status === "past_due" ? "Payment overdue" : data.status === "trialing" ? "Trial" : "Active";

  return <section id="plan" className="mt-8 border-y border-border py-6" aria-labelledby="plan-heading">
    <div className="flex flex-wrap items-center justify-between gap-3"><h2 id="plan-heading" className="text-xl font-semibold">Subscription</h2><Badge variant={pro ? "default" : "outline"}>{pro ? "Pro" : "Free"}</Badge></div>
    <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-3">
      <div className="rounded-md border border-border p-4"><dt className="text-xs text-muted-foreground">Current plan</dt><dd className="mt-1 font-semibold">{pro ? "Pro" : "Free"}</dd></div>
      <div className="rounded-md border border-border p-4"><dt className="text-xs text-muted-foreground">Status</dt><dd className="mt-1 flex items-center gap-2 font-semibold">{isLoading && pro && <LoaderCircle className="h-4 w-4 animate-spin text-primary" aria-hidden="true" />}{status}</dd></div>
      <div className="rounded-md border border-border p-4"><dt className="text-xs text-muted-foreground">{ending ? "Pro ends on" : "Next payment"}</dt><dd className="mt-1 font-semibold">{pro && data?.billed && until ? until : "–"}</dd></div>
    </dl>
    {!pro && role && !proBenefits(role).length && <p className="mt-4 text-sm text-muted-foreground">Everything workers can use today is included on the Free plan.</p>}
    {!pro && (!role || proBenefits(role).length > 0) && <div className="mt-4 space-y-3 text-sm text-muted-foreground"><p>Client Pro is {PRO_PRICE_LABEL}.</p><ProUpgradeButton />{!PRO_CHECKOUT_URL && <p>Subscription checkout is not available yet.</p>}</div>}
    {role === "client" && <div className="mt-8"><h3 className="text-lg font-semibold">Compare Free and Pro</h3><ClientPlanComparison className="mt-4" /></div>}
    <h3 className="mt-8 text-lg font-semibold">All plans</h3>
    <PlansOutline className="mt-4" current={role ? `${role}-${pro ? "pro" : "free"}` : undefined} />
    {pro && error && <p role="alert" className="mt-4 text-sm text-destructive">{(error as Error).message}</p>}
    {pro && data && !data.billed && <p className="mt-4 text-sm text-muted-foreground">Your Pro access is complimentary. Nothing is being charged, so there is nothing to cancel.</p>}
    {pro && data?.billed && ending && <p className="mt-4 text-sm text-muted-foreground">Your subscription is cancelled and will not renew. You keep Pro{until ? ` until ${until}` : " until the end of the period you paid for"}, then your account moves to the Free plan.</p>}
    {pro && data?.billed && !ending && <Button className="mt-4" variant="outline" disabled={cancel.isPending} onClick={() => setConfirm(true)}>{cancel.isPending ? "Cancelling…" : "Cancel subscription"}</Button>}
    <AlertDialog open={confirm} onOpenChange={setConfirm}><AlertDialogContent>
      <AlertDialogHeader><AlertDialogTitle>Cancel your Pro subscription?</AlertDialogTitle><AlertDialogDescription>You will not be charged again. Pro stays on{until ? ` until ${until}` : " until the end of the period you already paid for"}, then your account moves to the Free plan.</AlertDialogDescription></AlertDialogHeader>
      <AlertDialogFooter><AlertDialogCancel>Keep Pro</AlertDialogCancel><AlertDialogAction onClick={() => cancel.mutate()}>Cancel subscription</AlertDialogAction></AlertDialogFooter>
    </AlertDialogContent></AlertDialog>
  </section>;
}
