import { useState } from "react";
import type { FormEvent } from "react";
import { Link, Navigate, useSearchParams, useNavigate } from "react-router-dom";
import { BriefcaseBusiness, LoaderCircle, UserRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { useAuth } from "@/contexts/auth-context";
import { supabase } from "@/integrations/supabase/client";
import logoFull from "@/assets/logo-full.svg";

type AuthMode = "sign-in" | "sign-up";
type SignupRole = "client" | "worker";

const Auth = () => {
  const navigate = useNavigate();
  const { user, role, loading } = useAuth();
  const [searchParams] = useSearchParams();
  const roleParam = searchParams.get("role");
  const initialRole: SignupRole | null = roleParam === "client" || roleParam === "worker" ? roleParam : null;
  const [mode, setMode] = useState<AuthMode>(searchParams.get("mode") === "signup" || initialRole ? "sign-up" : "sign-in");
  const [signupRole, setSignupRole] = useState<SignupRole | null>(initialRole);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  if (loading) {
    return (
      <main className="workspace-theme flex min-h-screen items-center justify-center bg-background text-foreground">
        <LoaderCircle className="h-6 w-6 animate-spin text-primary" aria-label="Loading account" />
      </main>
    );
  }

  if (user && role) return <Navigate to="/dashboard" replace />;

  const changeMode = (nextMode: AuthMode) => {
    setMode(nextMode);
    setErrorMessage("");
    setSuccessMessage("");
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setErrorMessage("");
    setSuccessMessage("");

    if (mode === "sign-up" && !signupRole) {
      setErrorMessage("Choose whether you are joining as a Client or Worker.");
      return;
    }

    setBusy(true);
    if (mode === "sign-up") {
      const { data, error } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: {
          emailRedirectTo: window.location.origin,
          data: {
            name: name.trim(),
            phone: phone.trim() || null,
            role: signupRole,
          },
        },
      });

      setBusy(false);
      if (error) {
        setErrorMessage(error.message);
        return;
      }
      if (data.session) {
        navigate("/dashboard", { replace: true });
        return;
      }
      setSuccessMessage("Check your email to confirm your account, then return here to sign in.");
      return;
    }

    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    setBusy(false);
    if (error) {
      setErrorMessage(error.message === "Invalid login credentials" ? "That email and password do not match." : error.message);
      return;
    }
    navigate("/dashboard", { replace: true });
  };

  return (
    <main className="workspace-theme min-h-screen bg-background text-foreground">
      <header className="border-b border-border">
        <div className="container flex h-16 items-center justify-between px-6">
          <Link to="/" aria-label="FrustFreeOps home" className="flex items-center">
            <img src={logoFull} alt="FrustFreeOps" className="h-7 brightness-0 invert" />
          </Link>
          <Button asChild variant="outline" size="sm">
            <Link to="/">Back to site</Link>
          </Button>
        </div>
      </header>

      <div className="container grid min-h-[calc(100vh-4rem)] items-center gap-10 px-6 py-10 lg:grid-cols-[minmax(0,1fr)_26rem] lg:gap-16">
        <section className="order-2 max-w-2xl lg:order-1">
          <p className="mb-4 text-sm font-medium uppercase text-primary">FrustFreeOps workspace</p>
          <h1 className="max-w-xl text-4xl leading-tight sm:text-5xl">Work moves better when the right people are connected.</h1>
          <p className="mt-5 max-w-xl text-base leading-7 text-muted-foreground">
            Clients can post work and follow their tasks. Workers can browse open opportunities from one secure account.
          </p>
          <div className="mt-8 flex flex-wrap gap-3 text-sm text-muted-foreground">
            <span className="border-r border-border pr-3">Client accounts</span>
            <span className="border-r border-border pr-3">Worker accounts</span>
            <span>Private task records</span>
          </div>
        </section>

        <Card className="order-1 w-full rounded-md border-border bg-card shadow-card lg:order-2">
          <CardHeader className="space-y-4 pb-4">
            <div className="grid grid-cols-2 gap-1 rounded-md border border-border bg-background p-1" role="tablist" aria-label="Account access">
              <Button
                type="button"
                role="tab"
                aria-selected={mode === "sign-in"}
                variant={mode === "sign-in" ? "default" : "ghost"}
                onClick={() => changeMode("sign-in")}
              >
                Sign in
              </Button>
              <Button
                type="button"
                role="tab"
                aria-selected={mode === "sign-up"}
                variant={mode === "sign-up" ? "default" : "ghost"}
                onClick={() => changeMode("sign-up")}
              >
                Create account
              </Button>
            </div>
            <div>
              <CardTitle className="text-2xl">{mode === "sign-up" ? "Create your account" : "Welcome back"}</CardTitle>
              <CardDescription className="mt-2">
                {mode === "sign-up" ? "Choose how you will use the workspace." : "Sign in to continue to your workspace."}
              </CardDescription>
            </div>
          </CardHeader>
          <CardContent>
            {errorMessage && (
              <Alert variant="destructive" className="mb-4">
                <AlertDescription>{errorMessage}</AlertDescription>
              </Alert>
            )}
            {successMessage && (
              <Alert className="mb-4 border-primary/40">
                <AlertDescription>{successMessage}</AlertDescription>
              </Alert>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              {mode === "sign-up" && (
                <>
                  <fieldset className="space-y-2">
                    <legend className="text-sm font-medium">I’m joining as a</legend>
                    <div className="grid grid-cols-2 gap-2">
                      <Button
                        type="button"
                        variant={signupRole === "client" ? "default" : "outline"}
                        aria-pressed={signupRole === "client"}
                        onClick={() => { setSignupRole("client"); setErrorMessage(""); }}
                        className="h-11"
                      >
                        <UserRound aria-hidden="true" /> Client
                      </Button>
                      <Button
                        type="button"
                        variant={signupRole === "worker" ? "default" : "outline"}
                        aria-pressed={signupRole === "worker"}
                        onClick={() => { setSignupRole("worker"); setErrorMessage(""); }}
                        className="h-11"
                      >
                        <BriefcaseBusiness aria-hidden="true" /> Worker
                      </Button>
                    </div>
                  </fieldset>
                  <div className="space-y-2">
                    <Label htmlFor="full-name">Full name</Label>
                    <Input id="full-name" autoComplete="name" value={name} onChange={(event) => setName(event.target.value)} required />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="phone">Phone <span className="text-muted-foreground">(optional)</span></Label>
                    <Input id="phone" type="tel" autoComplete="tel" value={phone} onChange={(event) => setPhone(event.target.value)} />
                  </div>
                </>
              )}
              <div className="space-y-2">
                <Label htmlFor="email">Email</Label>
                <Input id="email" type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} required />
              </div>
              <div className="space-y-2">
                <Label htmlFor="password">Password</Label>
                <Input
                  id="password"
                  type="password"
                  autoComplete={mode === "sign-up" ? "new-password" : "current-password"}
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  required
                />
              </div>
              <Button type="submit" className="w-full" disabled={busy}>
                {busy && <LoaderCircle className="animate-spin" aria-hidden="true" />}
                {busy ? "Please wait…" : mode === "sign-up" ? "Create account" : "Sign in"}
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>
    </main>
  );
};

export default Auth;