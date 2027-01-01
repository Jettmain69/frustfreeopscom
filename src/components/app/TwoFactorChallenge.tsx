import { professionalWording } from "@/lib/member-wording";
import { useState } from "react";
import type { FormEvent } from "react";
import { LoaderCircle, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { isAuthenticatorCode } from "@/lib/two-factor";

/** Shown instead of the app until a signed-in account with 2-step sign-in enters its authenticator code. */
export function TwoFactorChallenge({ onVerified }: { onVerified: () => void }) {
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!isAuthenticatorCode(code)) { setError("Enter the 6-digit code from your authenticator app."); return; }
    setBusy(true); setError("");
    const { data } = await supabase.auth.mfa.listFactors();
    const factor = data?.totp?.find(f => f.status === "verified");
    if (!factor) { setBusy(false); setError("We couldn't find your authenticator setup. Sign out and try again."); return; }
    const { error: err } = await supabase.auth.mfa.challengeAndVerify({ factorId: factor.id, code: code.trim() });
    setBusy(false);
    if (err) { setError("That code is not right or has expired. Try the newest code in your app."); setCode(""); return; }
    onVerified();
  };
  return <main className="flex min-h-screen items-center justify-center bg-background p-4 text-foreground">
    <form onSubmit={submit} className="w-full max-w-sm space-y-5 rounded-lg border border-border bg-card p-6">
      <div><ShieldCheck className="h-8 w-8 text-primary" aria-hidden="true" /><h1 className="mt-3 text-2xl font-semibold">Enter your sign-in code</h1><p className="mt-2 text-sm text-muted-foreground">Open your authenticator app and enter the 6-digit code for FrustFreeOps.</p></div>
      {error && <p role="alert" className="text-sm text-destructive">{professionalWording(error)}</p>}
      <div className="space-y-2"><Label htmlFor="totp-code">Authenticator code</Label><Input id="totp-code" autoFocus inputMode="numeric" autoComplete="one-time-code" maxLength={6} className="tracking-widest" value={code} onChange={e => setCode(e.target.value.replace(/\D/g, ""))} /></div>
      <Button type="submit" className="w-full" disabled={busy}>{busy && <LoaderCircle className="animate-spin" />}Verify and continue</Button>
      <Button type="button" variant="ghost" className="w-full" disabled={busy} onClick={() => void supabase.auth.signOut({ scope: "local" })}>Sign out</Button>
    </form>
  </main>;
}
