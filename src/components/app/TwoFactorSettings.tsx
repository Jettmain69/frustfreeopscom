import { professionalWording } from "@/lib/member-wording";
import { useCallback, useEffect, useState } from "react";
import { LoaderCircle, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "@/hooks/use-toast";
import { isAuthenticatorCode } from "@/lib/two-factor";

type Setup = { factorId: string; qr: string; secret: string };

export function TwoFactorSettings() {
  const [activeId, setActiveId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [setup, setSetup] = useState<Setup | null>(null);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [disabling, setDisabling] = useState(false);
  const load = useCallback(async () => {
    const { data } = await supabase.auth.mfa.listFactors();
    setActiveId(data?.totp?.find(f => f.status === "verified")?.id ?? null);
    setLoading(false);
  }, []);
  useEffect(() => { void load(); }, [load]);

  const start = async () => {
    setBusy(true); setError("");
    const { data: existing } = await supabase.auth.mfa.listFactors();
    // An abandoned setup leaves an unconfirmed entry behind; clear it so a fresh QR code can be issued.
    for (const f of existing?.all ?? []) if (f.factor_type === "totp" && f.status === "unverified") await supabase.auth.mfa.unenroll({ factorId: f.id });
    const { data, error: e } = await supabase.auth.mfa.enroll({ factorType: "totp", friendlyName: `Authenticator ${Date.now()}` });
    setBusy(false);
    if (e || !data) { setError(e?.message ?? "Setup could not be started. Please try again."); return; }
    setSetup({ factorId: data.id, qr: data.totp.qr_code, secret: data.totp.secret }); setCode("");
  };
  const confirm = async () => {
    if (!setup) return;
    if (!isAuthenticatorCode(code)) { setError("Enter the 6-digit code from your authenticator app."); return; }
    setBusy(true); setError("");
    const { error: e } = await supabase.auth.mfa.challengeAndVerify({ factorId: setup.factorId, code: code.trim() });
    setBusy(false);
    if (e) { setError("That code is not right. Check your app and try again."); return; }
    setSetup(null); setCode(""); await load();
    toast({ title: "2-step sign-in is on", description: "You'll be asked for a code from your authenticator app each time you sign in." });
  };
  const cancel = async () => { if (setup) await supabase.auth.mfa.unenroll({ factorId: setup.factorId }); setSetup(null); setError(""); };
  const turnOff = async () => {
    if (!activeId) return;
    if (!isAuthenticatorCode(code)) { setError("Enter the 6-digit code from your authenticator app to turn this off."); return; }
    setBusy(true); setError("");
    // A current code proves the person switching it off still holds the authenticator.
    const { error: wrong } = await supabase.auth.mfa.challengeAndVerify({ factorId: activeId, code: code.trim() });
    if (wrong) { setBusy(false); setError("That code is not right. Check your app and try again."); return; }
    const { error: e } = await supabase.auth.mfa.unenroll({ factorId: activeId });
    setBusy(false);
    if (e) { setError(e.message); return; }
    setDisabling(false); setCode("");
    await supabase.auth.refreshSession(); await load();
    toast({ title: "2-step sign-in is off" });
  };

  return <section className="mt-8 border-y border-border py-6" aria-labelledby="two-factor-heading">
    <div className="flex flex-wrap items-center justify-between gap-3"><h2 id="two-factor-heading" className="text-xl font-semibold">2-step sign-in</h2>{!loading && <Badge variant={activeId ? "default" : "outline"}><ShieldCheck className="mr-1 h-4 w-4" />{activeId ? "On" : "Off"}</Badge>}</div>
    <p className="mt-2 text-sm text-muted-foreground">Add a second step with Google Authenticator or any authenticator app. After your password or email code, you enter a 6-digit code from the app.</p>
    {error && <p role="alert" className="mt-3 text-sm text-destructive">{professionalWording(error)}</p>}
    {loading ? <LoaderCircle className="mt-4 animate-spin text-primary" aria-label="Loading 2-step sign-in" />
      : setup ? <div className="mt-4 space-y-4">
        <p className="text-sm">1. Open your authenticator app and scan this QR code.</p>
        <img src={setup.qr} alt="QR code for your authenticator app" className="h-44 w-44 rounded-md bg-white p-2" />
        <p className="text-sm text-muted-foreground">Can't scan? Enter this key in the app: <code className="break-all rounded bg-muted px-1.5 py-0.5 text-foreground">{setup.secret}</code></p>
        <div className="space-y-2"><Label htmlFor="totp-setup-code">2. Enter the 6-digit code the app shows</Label><Input id="totp-setup-code" className="w-40 tracking-widest" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={e => setCode(e.target.value.replace(/\D/g, ""))} /></div>
        <div className="flex gap-2"><Button disabled={busy} onClick={() => void confirm()}>{busy && <LoaderCircle className="animate-spin" />}Turn on</Button><Button variant="outline" disabled={busy} onClick={() => void cancel()}>Cancel</Button></div>
      </div>
      : activeId ? (disabling ? <div className="mt-4 space-y-3">
          <div className="space-y-2"><Label htmlFor="totp-off-code">Enter a current code from your authenticator app to turn 2-step sign-in off</Label><Input id="totp-off-code" className="w-40 tracking-widest" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={e => setCode(e.target.value.replace(/\D/g, ""))} /></div>
          <div className="flex gap-2"><Button variant="destructive" disabled={busy} onClick={() => void turnOff()}>{busy && <LoaderCircle className="animate-spin" />}Turn off</Button><Button variant="outline" disabled={busy} onClick={() => { setDisabling(false); setCode(""); setError(""); }}>Cancel</Button></div>
        </div> : <div className="mt-4 space-y-2"><Button variant="outline" disabled={busy} onClick={() => { setError(""); setCode(""); setDisabling(true); }}>Turn off 2-step sign-in</Button><p className="text-xs text-muted-foreground">Lost your authenticator? There are no backup codes, so contact Customer Support and our team will verify you before removing it.</p></div>)
      : <Button className="mt-4" disabled={busy} onClick={() => void start()}>{busy && <LoaderCircle className="animate-spin" />}Set up authenticator app</Button>}
  </section>;
}
