import { professionalWording } from "@/lib/member-wording";
import { useCallback, useEffect, useState } from "react";
import { AppHeader } from '@/components/app/AppHeader';
import { ManageWhopAccountButton } from '@/components/app/ManageWhopAccountButton';
import { Link, Navigate } from "react-router-dom";
import { CheckCircle2, CircleAlert, CloudOff, LoaderCircle, RefreshCw, ShieldCheck } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/contexts/auth-context";
import { acceptedDocuments, DOCUMENT_LABELS, ELIGIBILITY_MESSAGES, isRestricted, payoutWays, profileEligibility } from "@/lib/payout-country";
import { WHOP_MODE, whopPayoutSetup, workerPayoutVerified, workerWhopApproved, type PayoutSetupResult } from "@/lib/payouts";
import { COUNTRIES } from "@/lib/signup";

const STATUS_TEXT: Record<string, string> = {
  pending: "Whop is checking your details. This can take a little while.",
  processing: "Whop is checking your details. This can take a little while.",
  manual_review: "Whop is reviewing your details by hand. This can take longer than usual.",
  action_required: "Whop needs more information from you. Continue on Whop to see what is missing.",
  rejected: "Whop did not approve your identity check. Continue on Whop to see why, or contact Support.",
};

export default function PayoutSetup() {
  const { user, role, profile, loading, refreshProfile } = useAuth();
  const [result, setResult] = useState<PayoutSetupResult | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [checking, setChecking] = useState(false);
  const check = useCallback(async (recheck = false) => {
    if (!user?.email || role !== "worker") return;
    setChecking(true); setError("");
    try {
      setResult(await whopPayoutSetup(user.id, user.email, "status", recheck));
      await refreshProfile();
    } catch (e) { setError(e instanceof Error ? e.message : "Verification could not be checked."); }
    finally { setChecking(false); }
  }, [user, role, refreshProfile]);
  useEffect(() => { void check(); }, [check]);
  const start = async () => {
    if (!user?.email) return;
    setBusy(true); setError("");
    try {
      const next = await whopPayoutSetup(user.id, user.email, "start");
      if (next.url) window.location.assign(next.url);
      else { setResult(next); await refreshProfile(); }
    } catch (e) { setError(e instanceof Error ? e.message : "Payout verification could not be started."); }
    finally { setBusy(false); }
  };
  if (loading) return <main className="workspace-theme flex min-h-screen items-center justify-center bg-background"><LoaderCircle className="animate-spin text-primary" aria-label="Loading" /></main>;
  if (!user) return <Navigate to="/auth" replace />;
  if (role !== "worker") return <Navigate to="/dashboard" replace />;

  const eligibility = result?.eligibility ?? profileEligibility(profile);
  const verified = eligibility === "eligible" && workerPayoutVerified(profile);
  // An approval from the old test environment never counts as a live identity check.
  const status = (profile?.whop_account_environment === WHOP_MODE ? profile.whop_verification_status : result?.status) ?? "not_started";
  const needsMethod = status === "approved" && !profile?.payout_method_status;
  const methodUnknown = needsMethod && (result?.method_check === "unavailable" || profile?.payout_account_state === "checking" || Boolean(error));
  const country = COUNTRIES.find(c => c.code === profile?.country)?.name ?? "your country";
  const documents = acceptedDocuments(profile?.country);
  const message = eligibility && ELIGIBILITY_MESSAGES[eligibility];
  const waiting = busy || checking;
  const again = (label: string, recheck: boolean) => <Button variant="outline" onClick={() => void check(recheck)} disabled={waiting}>{checking ? <LoaderCircle className="animate-spin" /> : <RefreshCw />}{label}</Button>;
  const stopped = eligibility && (isRestricted(eligibility) || eligibility === "country_missing");

  return <main className="workspace-theme min-h-screen bg-background text-foreground"><AppHeader /><section className="container max-w-2xl px-6 py-12">
    <ShieldCheck className="h-9 w-9 text-primary" aria-hidden="true" />
    <h1 className="mt-5 text-3xl">Payout details</h1>
    <div className="mt-4"><ManageWhopAccountButton disabled={busy || checking} /></div>
    <div className="mt-6 space-y-4" aria-live="polite">
      {profile?.payout_account_state === "deleted" ? <p>Whop deleted this account. Contact support for a review before reconnecting.</p>
        : profile?.payout_account_state === "restricted" && status === "approved" && !needsMethod ? <><p>Whop has not enabled payouts on this account. Contact support or check again.</p>{again("Check status", false)}</>
        : !message ? <>{checking && <p role="status" className="flex items-center gap-2 text-muted-foreground"><LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />Checking payouts in {country}…</p>}{!checking && again("Try again", true)}</>
        : stopped || eligibility === "verification_unavailable" ? <>
          <div className="flex items-start gap-3 rounded-lg border border-border bg-card p-5">
            {stopped ? <CircleAlert className="mt-0.5 h-5 w-5 shrink-0 text-primary" aria-hidden="true" /> : <CloudOff className="mt-0.5 h-5 w-5 shrink-0 text-primary" aria-hidden="true" />}
            <div className="min-w-0"><h2 className="font-sans text-base font-semibold">{message.title}</h2><p className="mt-1 text-sm text-muted-foreground">{message.body}</p></div>
          </div>
          {stopped && (workerWhopApproved(profile) || Number(profile?.wallet_balance ?? 0) > 0) && <p className="text-sm text-muted-foreground">Money you have already earned stays yours. You can still ask to withdraw it in <Link to="/wallet" className="text-primary underline">Wallet</Link>; Whop makes the final decision on each payout.</p>}
          {stopped && <p className="text-sm text-muted-foreground">Your account stays open, and anything you do as a Client is not affected.</p>}
          <div className="flex flex-wrap gap-3">
            {eligibility === "verification_unavailable" ? again("Try again", true) : eligibility === "payout_unavailable" ? again("Check again", true) : <Button asChild variant="outline"><Link to="/support">Contact Support</Link></Button>}
            <Button asChild variant={stopped ? "default" : "outline"}><Link to="/home">Browse tasks</Link></Button>
          </div>
        </>
        : status === "approved" && !verified && (profile?.payout_method_status || profile?.payout_account_state === "unknown") ? <><p>Paid work is awaiting clearance. Check again or contact support. You do not need to re-enter your bank details.</p>{again("Check status", false)}</>
        : verified ? <><Badge className="gap-1 text-sm"><CheckCircle2 className="h-4 w-4" />Verified</Badge><p className="text-muted-foreground">Your payout method is saved. You can now take tasks and receive funds.</p><Button asChild><Link to="/home">Browse tasks</Link></Button></>
        : <>
          <p className="text-muted-foreground">{methodUnknown ? "Wait for Whop to confirm the saved destination." : needsMethod ? "Whop approved your identity. Add a payout method so you can receive funds. You need this before you can send interest in a task." : "Complete your profile with your payout details: verify your identity and add a payout method so you can receive funds. You need this before you can send interest in a task."}</p>
          {(methodUnknown || STATUS_TEXT[status]) && <p role="status" className="rounded-lg border border-primary/40 bg-primary/5 p-4 text-sm">{methodUnknown ? "We could not check your saved payout method just now. This is temporary. Please try again in a few minutes." : STATUS_TEXT[status]}</p>}
          <dl className="space-y-4 rounded-lg border border-border bg-card p-5 text-sm">
            {result?.methods && <div><dt className="font-semibold">How you can be paid</dt><dd className="mt-1 text-muted-foreground">{payoutWays(result.methods)}{result.methods.has_bank && result.methods.required_fields.length > 0 && ` For a bank transfer, Whop usually asks for: ${result.methods.required_fields.join(", ")}.`}</dd></div>}
            {!needsMethod && <div><dt className="font-semibold">Identity documents Whop accepts in {country}</dt><dd className="mt-1 text-muted-foreground"><ul className="list-disc pl-5">{documents.map(d => <li key={d}>{DOCUMENT_LABELS[d]}</li>)}</ul><p className="mt-1">You need one of these and a photo of your face. Whop makes the final decision.</p></dd></div>}
          </dl>
          <div className="flex flex-wrap gap-3">{!methodUnknown && <Button onClick={() => void start()} disabled={waiting}>{busy && <LoaderCircle className="animate-spin" />}{needsMethod ? "Add a payout method" : STATUS_TEXT[status] ? "Continue on Whop" : "Complete Payout Verification"}</Button>}{again(methodUnknown ? "Try again" : "Check status", false)}</div>
          <p className="text-sm text-muted-foreground"><Link to="/home" className="text-primary underline">Keep browsing tasks</Link> and finish this later.</p>
        </>}
    </div>
    {error && !verified && <p role="alert" className="mt-4 text-sm text-destructive">{professionalWording(error)}</p>}
  </section></main>;
}
