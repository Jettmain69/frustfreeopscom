import { useState, type FormEvent } from "react";
import { Navigate } from "react-router-dom";
import { useAuth } from "@/contexts/auth-context";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import logo from "@/assets/logo-full.svg";

export default function TeamLogin() {
  const { user, teamRole, loading } = useAuth();
  const [show, setShow] = useState(false);
  const [reset, setReset] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const email = String(form.get("email")).trim();
    setBusy(true);
    setMessage("");
    try {
      const { error } = reset
        ? await supabase.auth.resetPasswordForEmail(email, { redirectTo: location.origin + "/reset-password" })
        : await supabase.auth.signInWithPassword({ email, password: String(form.get("password")) });
      if (error) setMessage(error.message);
      else if (reset) setMessage("If this address is registered, check your email for a password link.");
    } catch { setMessage("Connection failed. Please try again."); }
    finally { setBusy(false); }
  }
  if (!loading && user && teamRole) return <Navigate replace to="/admin" />;
  return <main className="surface-dark grid min-h-screen place-items-center px-4 py-12">
    <section className="w-full max-w-md">
      <img className="mx-auto mb-8 h-8" src={logo} alt="FrustFreeOps" />
      <div className="rounded-xl border bg-card p-7 text-card-foreground shadow-xl">
        <h1 className="text-2xl font-semibold">{reset ? "Reset your password" : "Team sign-in"}</h1>
        <p className="mb-6 mt-2 text-sm text-muted-foreground">Authorised personnel only. Access is by invitation from a Super Admin.</p>
        {loading ? <p role="status">Checking access…</p> : user ? <>
          <p role="alert">This session has no active team access. Contact a Super Admin or sign in with another account.</p>
          <Button className="mt-4" onClick={() => void supabase.auth.signOut({scope:"local"})}>Sign out</Button>
        </> : <form onSubmit={submit} className="space-y-5">
          <label className="block text-sm">Company email<Input name="email" type="email" autoComplete="username" required /></label>
          {!reset && <div className="relative"><label className="block text-sm">Password<Input className="pr-20" name="password" autoComplete="current-password" type={show ? "text" : "password"} required /></label>
            <button type="button" className="absolute bottom-2 right-3 text-sm text-primary" onClick={() => setShow(!show)}>{show ? "Hide" : "Show"}</button></div>}
          {message && <p role="status" className="text-sm">{message}</p>}
          <Button className="w-full" disabled={busy}>{busy ? "Please wait…" : reset ? "Send reset link" : "Sign in"}</Button>
          <button type="button" className="text-sm text-primary" onClick={() => {setMessage(""); setReset(!reset);}}>{reset ? "Back to sign-in" : "Forgot password?"}</button>
        </form>}
      </div>
    </section>
  </main>;
}
