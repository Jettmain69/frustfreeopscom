import { professionalWording } from "@/lib/member-wording";
import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { supabase } from "@/integrations/supabase/client";
import { SEO } from "@/components/SEO";

const passwordSchema = z.string().min(8, "Use at least 8 characters.").max(72, "Use 72 characters or fewer.");

const ResetPassword = () => {
  const navigate = useNavigate();
  const [ready, setReady] = useState(() => window.location.hash.includes("type=recovery"));
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);

  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((event) => { if (event === "PASSWORD_RECOVERY") setReady(true); });
    return () => data.subscription.unsubscribe();
  }, []);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const parsed = passwordSchema.safeParse(password);
    if (!parsed.success) { setError(parsed.error.issues[0].message); return; }
    if (password !== confirm) { setError("Passwords do not match."); return; }
    setBusy(true); setError("");
    const { error: err } = await supabase.auth.updateUser({ password });
    setBusy(false);
    if (err) { setError(err.message); return; }
    setDone(true);
    const { data } = await supabase.auth.getUser();
    if (data.user?.app_metadata.account_kind === "employee") window.location.replace("/team-login");
    else setTimeout(() => navigate("/dashboard", { replace: true }), 1500);
  };

  return (
    <main className="workspace-theme flex min-h-screen items-center justify-center bg-background px-4 text-foreground">
      <SEO title="Reset password | FrustFreeOps" description="Set a new password for your FrustFreeOps account." path="/reset-password" />
      <Card className="w-full max-w-md rounded-md border-border bg-card shadow-card">
        <CardHeader><CardTitle className="text-2xl">Set a new password</CardTitle><CardDescription>Choose a new password for your account.</CardDescription></CardHeader>
        <CardContent>
          {!ready ? <div className="space-y-4"><p className="text-sm text-muted-foreground">This reset link is invalid or has expired. Request a new one from the sign-in page.</p><Button asChild className="w-full"><Link to="/auth">Back to sign in</Link></Button><Button asChild variant="outline" className="w-full"><Link to="/team-login">Team sign-in</Link></Button></div>
          : done ? <Alert className="border-primary/40"><AlertDescription>Password updated. Taking you to your dashboard…</AlertDescription></Alert>
          : <form onSubmit={submit} className="space-y-4">
              {error && <Alert variant="destructive"><AlertDescription>{professionalWording(error)}</AlertDescription></Alert>}
              <div className="space-y-2"><Label htmlFor="new-password">New password</Label><Input id="new-password" type="password" autoComplete="new-password" value={password} onChange={e => setPassword(e.target.value)} required /></div>
              <div className="space-y-2"><Label htmlFor="confirm-password">Confirm password</Label><Input id="confirm-password" type="password" autoComplete="new-password" value={confirm} onChange={e => setConfirm(e.target.value)} required /></div>
              <Button type="submit" className="w-full" disabled={busy}>{busy ? "Saving…" : "Update password"}</Button>
            </form>}
        </CardContent>
      </Card>
    </main>
  );
};
export default ResetPassword;
