import { useCallback, useEffect, useState } from "react";
import { AppHeader } from '@/components/app/AppHeader';
import { Link, Navigate } from "react-router-dom";
import { Check, CheckCircle2, LoaderCircle, RefreshCw, ShieldCheck } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/contexts/auth-context";
import { whopPayoutSetup, workerPayoutVerified } from "@/lib/payouts";

export default function PayoutSetup() {
  const { user, role, profile, loading, refreshProfile } = useAuth();
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [checking, setChecking] = useState(false);
  const verified = workerPayoutVerified(profile);
  const check = useCallback(async () => {
    if (!user?.email || role !== "worker") return;
    setChecking(true); setError("");
    try {
      const result = await whopPayoutSetup(user.id, user.email, "status");
      setStatus(result.status);
      await refreshProfile();
    } catch (e) { setError(e instanceof Error ? e.message : "Verification could not be checked."); }
    finally { setChecking(false); }
  }, [user, role, refreshProfile]);
  useEffect(() => { void check(); }, [check]);
  const start = async () => {
    if (!user?.email) return;
    setBusy(true); setError("");
    try {
      const result = await whopPayoutSetup(user.id, user.email, "start");
      if (result.url) window.location.assign(result.url);
      else { setStatus(result.status); await refreshProfile(); }
    } catch (e) { setError(e instanceof Error ? e.message : "Payout verification could not be started."); }
    finally { setBusy(false); }
  };
  if (loading) return <main className="workspace-theme flex min-h-screen items-center justify-center bg-background"><LoaderCircle className="animate-spin text-primary" aria-label="Loading" /></main>;
  if (!user) return <Navigate to="/auth" replace />;
  if (role !== "worker") return <Navigate to="/dashboard" replace />;
  return <main className="workspace-theme min-h-screen bg-background text-foreground"><AppHeader /><section className="container max-w-2xl px-6 py-12">
    <ol className="mb-8 flex flex-wrap gap-3 text-xs text-muted-foreground" aria-label="Onboarding steps">
      {['Sign Up', 'Log In', 'Whop Payout Onboarding', 'Dashboard'].map((step, i) => <li key={step} className="flex items-center gap-1.5" aria-current={i === (verified ? 3 : 2) ? 'step' : undefined}>{i < (verified ? 3 : 2) && <Check className="h-3 w-3 text-primary" />}{step}{i < 3 && <span aria-hidden="true" className="ml-2">→</span>}</li>)}
    </ol>
    <ShieldCheck className="h-9 w-9 text-primary" aria-hidden="true" />
    <h1 className="mt-5 text-3xl">Payout verification</h1>
    {verified ? <div className="mt-6 space-y-4"><Badge className="gap-1 text-sm"><CheckCircle2 className="h-4 w-4" />Verified</Badge><p className="text-muted-foreground">Your account is verified and your dashboard is unlocked.</p><Button asChild><Link to="/dashboard">Continue to dashboard</Link></Button></div>
      : <div className="mt-6 space-y-4"><p className="text-muted-foreground">Complete automated payout verification to start taking tasks.</p>{status && status !== 'not_started' && <p role="status" className="text-sm text-muted-foreground">{status === 'approved' ? 'Updating your account…' : `Verification status: ${status.replace(/_/g, ' ')}`}</p>}<div className="flex flex-wrap gap-3"><Button onClick={() => void start()} disabled={busy || checking}>{busy && <LoaderCircle className="animate-spin" />}Complete Payout Verification</Button><Button variant="outline" onClick={() => void check()} disabled={busy || checking}>{checking ? <LoaderCircle className="animate-spin" /> : <RefreshCw />}Check status</Button></div></div>}
    {error && <p role="alert" className="mt-4 text-sm text-destructive">{error}</p>}
  </section></main>;
}
