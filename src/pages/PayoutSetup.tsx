import { useEffect, useState } from "react";
import { AppHeader } from '@/components/app/AppHeader';
import { Link, Navigate, useLocation } from "react-router-dom";
import { CheckCircle2, LoaderCircle, ShieldCheck } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/contexts/auth-context";
import { whopPayoutSetup } from "@/lib/payouts";

export default function PayoutSetup() {
  const { user, role, loading } = useAuth();
  const complete = useLocation().pathname.endsWith("/complete");
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const start = async () => {
    if (!user?.email) return;
    setBusy(true); setError("");
    try { const r = await whopPayoutSetup(user.id, user.email, "start"); if (r.url) window.location.assign(r.url); else setStatus(r.status); }
    catch (e) { setError((e as Error).message); setBusy(false); }
  };
  useEffect(() => {
    if (!complete || !user?.email || (role !== "worker" && role !== "client")) return;
    void whopPayoutSetup(user.id, user.email, "status").then(r => setStatus(r.status)).catch(e => setError((e as Error).message));
  }, [complete, user, role]);
  if (loading) return <main className="workspace-theme flex min-h-screen items-center justify-center"><LoaderCircle className="h-6 w-6 animate-spin" aria-label="Loading" /></main>;
  if (!user) return <Navigate to="/auth" replace />;
  if (role !== "worker" && role !== "client") return <Navigate to="/dashboard" replace />;
  const verified = status === "approved";
  return <main className="workspace-theme min-h-screen bg-background text-foreground"><AppHeader /><section className="container max-w-xl px-6 py-16">
    <ShieldCheck className="h-9 w-9 text-primary" aria-hidden="true" />
    <h1 className="mt-5 text-3xl">Payout verification</h1>
    {verified ? <div className="mt-6 space-y-4"><Badge className="gap-1 text-sm"><CheckCircle2 className="h-4 w-4" />Verified ✓</Badge><p className="text-muted-foreground">Your payout account is verified.</p></div>
      : complete && !status && !error ? <p role="status" className="mt-6 text-muted-foreground">Checking your verification…</p>
      : <div className="mt-6 space-y-4"><p className="text-muted-foreground">{status && status !== "not_started" ? `Verification status: ${status.replace("_", " ")}. You can continue if anything is still needed.` : "Verify your identity to receive payouts."}</p><Button onClick={() => void start()} disabled={busy}>{busy && <LoaderCircle className="animate-spin" />}Complete Payout Verification</Button></div>}
    {error && <p role="alert" className="mt-4 text-sm text-destructive">{error}</p>}
    <Button asChild variant="outline" className="mt-8"><a href="/dashboard">Back to dashboard</a></Button>
  </section></main>;
}
