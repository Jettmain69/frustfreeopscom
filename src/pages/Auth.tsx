import { useEffect, useState } from "react";
import { z } from "zod";
import type { FormEvent } from "react";
import { Link, Navigate, useLocation, useSearchParams } from "react-router-dom";
import { ArrowLeft, ArrowRight, BriefcaseBusiness, Check, Eye, EyeOff, LoaderCircle, UserRound } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useAuth } from "@/contexts/auth-context";
import { supabase } from "@/integrations/supabase/client";
import logoFull from "@/assets/logo-full.svg";
import { SignupPreferences } from "@/components/tasks/SignupPreferences";
import { intentDestination, loadIntent } from "@/lib/intent";
import { retryAfterSeconds } from "@/lib/auth-wait";
import { signupPayoutNotice } from "@/lib/payout-country";
import { addSkill, COUNTRIES, DUPLICATE_EMAIL_MESSAGE, isDuplicateSignup, signupBasicsSchema, signupConsentSchema, signupCountry, signupPreferences, statesForCountry } from "@/lib/signup";

type AuthMode = "sign-in" | "sign-up";
type SignupRole = "client" | "worker";

const Auth = () => {
  const { user, role, teamRole, loading } = useAuth();
  const [searchParams] = useSearchParams();
  const roleParam = searchParams.get("role");
  const initialRole: SignupRole | null = roleParam === "client" || roleParam === "worker" ? roleParam : null;
  const [mode, setMode] = useState<AuthMode>(searchParams.get("mode") === "signup" || initialRole ? "sign-up" : "sign-in");
  const [signupRole, setSignupRole] = useState<SignupRole | null>(initialRole);
  const [name, setName] = useState("");
  const [step, setStep] = useState<1 | 2>(1);
  const [categories, setCategories] = useState<string[]>([]);
  const [skills, setSkills] = useState<string[]>([]);
  const [skillDraft, setSkillDraft] = useState("");
  const [otherTasks, setOtherTasks] = useState("");
  const [country, setCountry] = useState("");
  const [state, setState] = useState("");
  const [agreedToTerms, setAgreedToTerms] = useState(false);
  const payoutNotice = signupPayoutNotice(signupRole, country, state);
  const reducedMotion = useReducedMotion();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  // A member who declined the terms lands here signed out, with the reason.
  const notice = (useLocation().state as { notice?: string } | null)?.notice;
  const [errorMessage, setErrorMessage] = useState(notice ?? "");
  const [successMessage, setSuccessMessage] = useState("");
  const [duplicateEmail, setDuplicateEmail] = useState(false);
  // Live countdown while the sign-in service makes the user wait before another reset email.
  const [resetWaitUntil, setResetWaitUntil] = useState(0);
  const [nowTick, setNowTick] = useState(() => Date.now());
  useEffect(() => {
    if (!resetWaitUntil) return;
    const id = window.setInterval(() => { const n = Date.now(); setNowTick(n); if (n >= resetWaitUntil) setResetWaitUntil(0); }, 250);
    return () => window.clearInterval(id);
  }, [resetWaitUntil]);
  const resetWait = resetWaitUntil ? Math.max(0, Math.ceil((resetWaitUntil - nowTick) / 1000)) : 0;
  const [resetSent, setResetSent] = useState(false);
  const [signInMethod, setSignInMethod] = useState<"password" | "link">("password");
  const [linkSent, setLinkSent] = useState(false);
  const useLink = mode === "sign-in" && signInMethod === "link";

  if (loading) {
    return (
      <main className="workspace-theme flex min-h-screen items-center justify-center bg-background text-foreground">
        <LoaderCircle className="h-6 w-6 animate-spin text-primary" aria-label="Loading account" />
      </main>
    );
  }

  // A visitor who chose a task or started a draft before registering continues there; everyone else opens their workspace.
  if (user && role) return <Navigate to={teamRole ? "/admin" : intentDestination(loadIntent(), role) ?? "/dashboard"} replace />;

  const changeMode = (nextMode: AuthMode) => {
    setMode(nextMode);
    setResetSent(false);
    setLinkSent(false);
    setStep(1);
    setDuplicateEmail(false);
    setAgreedToTerms(false);
    setErrorMessage("");
    setSuccessMessage("");
  };

  const createAccount = async (skip = false) => {
    if (!signupRole || busy) return;
    const basics = signupBasicsSchema.safeParse({ name, email, password, role: signupRole, country, state });
    if (!basics.success) {
      setErrorMessage(basics.error.issues[0]?.message ?? "Check your details.");
      return;
    }
    const consent = signupConsentSchema.safeParse(agreedToTerms);
    if (!consent.success) {
      setErrorMessage(consent.error.issues[0]?.message ?? "Agree to the terms to create your account.");
      return;
    }
    setErrorMessage("");
    setSuccessMessage("");
    setDuplicateEmail(false);
    setBusy(true);
    try {
      const { data, error } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: {
          emailRedirectTo: window.location.origin,
          data: {
            name: name.trim(),
            role: signupRole,
            agreed_to_terms: consent.data,
            country: signupCountry(country),
            state: basics.data.state,
            ...signupPreferences(signupRole, categories, addSkill(skills, skillDraft), otherTasks, skip),
          },
        },
      });

      if (error) {
        if (isDuplicateSignup(error.message, null)) { setDuplicateEmail(true); return; }
        setErrorMessage(error.message);
        return;
      }
      // An email that already has an account comes back without a new identity: no second account is created.
      if (isDuplicateSignup(null, data.user?.identities)) { setDuplicateEmail(true); return; }
      // With a session, the shared auth context redirects once the account loads.
      if (data.session) return;
      setSuccessMessage("Check your email to confirm your account, then return here to sign in.");
    } catch {
      setErrorMessage("We couldn't create your account. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  const sendReset = async () => {
    const parsed = z.string().trim().email().safeParse(email);
    setSuccessMessage("");
    if (resetWait > 0) return;
    if (!parsed.success) { setErrorMessage("Enter your email above, then select Forgot password."); return; }
    setErrorMessage("");
    setBusy(true);
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(parsed.data, { redirectTo: `${window.location.origin}/reset-password` });
      if (error) {
        const wait = retryAfterSeconds(error.message);
        if (wait) { setResetSent(false); setNowTick(Date.now()); setResetWaitUntil(Date.now() + wait * 1000); } else setErrorMessage(error.message);
        return;
      }
      setResetSent(true);
    } catch { setErrorMessage("We couldn't send the reset email. Please try again."); }
    finally { setBusy(false); }
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy) return;
    setErrorMessage("");
    setSuccessMessage("");
    if (mode === "sign-up") {
      const result = signupBasicsSchema.safeParse({ name, email, password, role: signupRole, country, state });
      if (!result.success) { setErrorMessage(result.error.issues[0]?.message ?? "Check your details."); return; }
      if (step === 1) { setStep(2); return; }
      await createAccount();
      return;
    }

    if (useLink) {
      const parsedEmail = z.string().trim().email().safeParse(email);
      if (!parsedEmail.success) { setErrorMessage("Enter a valid email address."); return; }
      setBusy(true);
      try {
        // Existing accounts only: new accounts must choose a role and accept the terms first.
        const { error } = await supabase.auth.signInWithOtp({ email: parsedEmail.data, options: { shouldCreateUser: false, emailRedirectTo: `${window.location.origin}/auth` } });
        if (error && !/signups not allowed/i.test(error.message)) { setErrorMessage(error.message); return; }
        // Opening the emailed link signs the member in; the shared auth context then redirects.
        setLinkSent(true);
      } catch { setErrorMessage("We couldn't send your login link. Please try again."); }
      finally { setBusy(false); }
      return;
    }

    setBusy(true);
    try {
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    if (error) {
      setErrorMessage(error.message === "Invalid login credentials" ? "That email and password do not match." : error.message);
      return;
    }
    // The shared auth context redirects once the account is loaded; navigating now would bounce back here.
    } catch {
      setErrorMessage("We couldn't sign you in. Please try again.");
    } finally { setBusy(false); }
  };

  return (
    <main className="workspace-theme min-h-screen bg-background text-foreground lg:pl-0 2xl:pr-0">
      <header className="surface-dark border-b border-border bg-background">
        <div className="container flex h-16 items-center justify-between px-6">
          <Link to="/" aria-label="FrustFreeOps home" className="flex items-center">
            <img src={logoFull} alt="FrustFreeOps" className="h-7" />
          </Link>
          <Button asChild variant="outline" size="sm">
            <Link to="/">Back to site</Link>
          </Button>
        </div>
      </header>

      <div className="container flex justify-center px-4 py-8 sm:px-6 sm:py-12">
        <Card className="w-full max-w-xl rounded-md border-border bg-card shadow-card">
          <CardHeader className="space-y-4 pb-4">
            <div className="grid grid-cols-2 gap-1 rounded-md border border-border bg-background p-1" role="tablist" aria-label="Account access">
              <Button
                type="button"
                role="tab"
                aria-selected={mode === "sign-in"}
                disabled={busy}
                variant={mode === "sign-in" ? "default" : "ghost"}
                onClick={() => changeMode("sign-in")}
              >
                Sign in
              </Button>
              <Button
                type="button"
                role="tab"
                aria-selected={mode === "sign-up"}
                disabled={busy}
                variant={mode === "sign-up" ? "default" : "ghost"}
                onClick={() => changeMode("sign-up")}
              >
                Create account
              </Button>
            </div>
            {mode === "sign-up" && !successMessage && <div className="space-y-3" aria-label={`Step ${step} of 2`}>
              <div className="flex items-center justify-between text-sm"><span className="font-medium">Step {step} of 2</span><span className="text-muted-foreground">{step === 1 ? "Basic info" : "Your preferences"}</span></div>
              <div className="grid grid-cols-2 gap-2" role="progressbar" aria-valuemin={0} aria-valuemax={2} aria-valuenow={step} aria-label="Signup progress"><div className="h-1.5 rounded-full bg-primary" /><div className={`h-1.5 rounded-full transition-colors ${step === 2 ? "bg-primary" : "bg-muted"}`} /></div>
            </div>}
            <div>
              <CardTitle className="text-2xl">{successMessage ? "You're almost there" : mode === "sign-up" ? step === 1 ? "Create your account" : signupRole === "client" ? "What’s on your to-do list?" : "Make work your own" : "Welcome back"}</CardTitle>
              <CardDescription className="mt-2">
                {successMessage ? "Confirm your email to get started." : mode === "sign-up" ? step === 1 ? "Quick tasks. Flexible work. Start with the basics." : "Your preferences are optional. You can skip this step." : "Sign in to continue to your workspace."}
              </CardDescription>
            </div>
          </CardHeader>
          <CardContent>
            {resetSent && mode === "sign-in" && <Alert className="mb-4 border-primary/40"><AlertDescription>If an account exists for that email, a password reset link is on its way.</AlertDescription></Alert>}
            {resetWait > 0 && mode === "sign-in" && (
              <Alert role="status" className="mb-4 border-destructive/30 bg-destructive/10 text-destructive">
                <AlertDescription>Please wait <strong className="tabular-nums">{resetWait} {resetWait === 1 ? "second" : "seconds"}</strong> before asking for another password reset email.</AlertDescription>
              </Alert>
            )}
            {errorMessage && (
              <Alert variant="destructive" className="mb-4">
                <AlertDescription>{errorMessage}</AlertDescription>
              </Alert>
            )}
            {duplicateEmail && (
              <Alert variant="destructive" className="mb-4">
                <AlertDescription className="space-y-3"><p>{DUPLICATE_EMAIL_MESSAGE}</p><Button type="button" size="sm" variant="outline" onClick={() => changeMode("sign-in")}>Sign in instead</Button></AlertDescription>
              </Alert>
            )}
            {successMessage && (
              <Alert className="mb-4 border-primary/40">
                <AlertDescription>{successMessage}</AlertDescription>
              </Alert>
            )}

            {!successMessage && <form onSubmit={handleSubmit}>
              <AnimatePresence mode="wait" initial={false}>
              <motion.div key={`${mode}-${step}`} initial={{ opacity: 0, y: reducedMotion ? 0 : 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: reducedMotion ? 0 : -8 }} transition={{ duration: reducedMotion ? 0 : 0.2 }} className="space-y-5">
              {mode === "sign-up" && step === 1 && (
                <>
                  <fieldset className="space-y-2">
                    <legend className="text-sm font-medium">I’m joining as a</legend>
                    <div className="grid grid-cols-2 gap-2">
                      <Button
                        type="button"
                        variant={signupRole === "client" ? "default" : "outline"}
                        aria-pressed={signupRole === "client"}
                        onClick={() => { setSignupRole("client"); setErrorMessage(""); }}
                         disabled={busy}
                         className="relative h-auto min-h-28 flex-col items-start justify-center gap-2 whitespace-normal rounded-md p-4 text-left"
                      >
                         <UserRound aria-hidden="true" className="h-6 w-6" /><span className="font-semibold">Client</span><span className="text-xs font-normal">Post tasks. Get things done.</span>{signupRole === "client" && <Check className="absolute right-3 top-3 h-4 w-4" />}
                      </Button>
                      <Button
                        type="button"
                        variant={signupRole === "worker" ? "default" : "outline"}
                        aria-pressed={signupRole === "worker"}
                        onClick={() => { setSignupRole("worker"); setErrorMessage(""); }}
                         disabled={busy}
                         className="relative h-auto min-h-28 flex-col items-start justify-center gap-2 whitespace-normal rounded-md p-4 text-left"
                      >
                         <BriefcaseBusiness aria-hidden="true" className="h-6 w-6" /><span className="font-semibold">Professional</span><span className="text-xs font-normal">Find tasks. Lock. Earn.</span>{signupRole === "worker" && <Check className="absolute right-3 top-3 h-4 w-4" />}
                      </Button>
                    </div>
                  </fieldset>
                  <div className="space-y-2">
                    <Label htmlFor="full-name">Full name</Label>
                    <Input id="full-name" autoComplete="name" value={name} onChange={(event) => setName(event.target.value)} required />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="country">Country</Label>
                    <select id="country" autoComplete="country" value={country} required disabled={busy} onChange={(event) => { setCountry(event.target.value); setState(""); }} className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                      <option value="" disabled>Select your country</option>
                      {COUNTRIES.map((item) => <option key={item.code} value={item.code}>{item.name}</option>)}
                    </select>
                    {payoutNotice && <p role="status" className="rounded-md border border-primary/40 bg-primary/5 px-3 py-2 text-sm text-muted-foreground">{payoutNotice}</p>}
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="state">State / Region</Label>
                    <select id="state" autoComplete="address-level1" value={state} required disabled={busy || !country} onChange={(event) => setState(event.target.value)} className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50">
                      <option value="" disabled>{country ? "Select your state or region" : "Select your country first"}</option>
                      {statesForCountry(country).map((name) => <option key={name} value={name}>{name}</option>)}
                    </select>
                  </div>
                </>
              )}
              {(mode === "sign-in" || step === 1) && <>
              {mode === "sign-in" && <div className="grid grid-cols-2 gap-1 rounded-md bg-muted p-1" role="radiogroup" aria-label="How to sign in">
                {([["password", "Password"], ["link", "Email link"]] as const).map(([value, label]) => <button key={value} type="button" role="radio" aria-checked={signInMethod === value} disabled={busy} onClick={() => { setSignInMethod(value); setLinkSent(false); setErrorMessage(""); setResetSent(false); }} className={`rounded px-3 py-1.5 text-sm font-medium transition-colors ${signInMethod === value ? "bg-primary/15 text-primary" : "text-muted-foreground hover:text-foreground"}`}>{label}</button>)}
              </div>}
              <div className="space-y-2">
                <Label htmlFor="email">Email</Label>
                <Input id="email" type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} required />
                {useLink && <p className="text-xs text-muted-foreground">We'll email you a login link. No password needed.</p>}
              </div>
              {!useLink && <div className="space-y-2">
                <Label htmlFor="password">Password</Label>
                <div className="relative">
                <Input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  className="pr-12"
                  autoComplete={mode === "sign-up" ? "new-password" : "current-password"}
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  required
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="absolute right-0 top-0 h-10 w-10 text-muted-foreground hover:text-foreground"
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  aria-controls="password"
                  aria-pressed={showPassword}
                  onClick={() => setShowPassword((visible) => !visible)}
                >
                  {showPassword ? <EyeOff aria-hidden="true" /> : <Eye aria-hidden="true" />}
                </Button>
                </div>
                {mode === "sign-in" && <div className="flex justify-end"><button type="button" disabled={busy || resetWait > 0} onClick={() => void sendReset()} className="text-sm font-medium text-primary underline-offset-4 hover:underline disabled:cursor-not-allowed disabled:opacity-60 disabled:no-underline">{resetWait > 0 ? `Forgot password? Try again in ${resetWait}s` : "Forgot password?"}</button></div>}
              </div>}
              </>}
              {mode === "sign-up" && step === 2 && signupRole && <SignupPreferences role={signupRole} categories={categories} onCategories={setCategories} skills={skills} onSkills={setSkills} draft={skillDraft} onDraft={setSkillDraft} onAddSkill={() => { setSkills(addSkill(skills, skillDraft)); setSkillDraft(""); }} otherTasks={otherTasks} onOtherTasks={setOtherTasks} disabled={busy} />}
              {mode === "sign-up" && step === 2 && <Button type="button" variant="ghost" size="sm" disabled={busy} onClick={() => { setStep(1); setErrorMessage(""); }}><ArrowLeft />Back</Button>}
              {mode === "sign-up" && <div className="flex items-start gap-3">
                <Checkbox id="terms-consent" checked={agreedToTerms} required disabled={busy} onCheckedChange={(checked) => { setAgreedToTerms(checked === true); setErrorMessage(""); }} className="mt-1" />
                <Label htmlFor="terms-consent" className="text-sm font-normal leading-6">
                  I agree to the <Link to="/terms" target="_blank" rel="noopener noreferrer" className="text-primary underline underline-offset-4">Terms of Service</Link> and <Link to="/privacy" target="_blank" rel="noopener noreferrer" className="text-primary underline underline-offset-4">Privacy Policy</Link>
                </Label>
              </div>}
              <Button type="submit" className="h-11 w-full" disabled={busy || (mode === "sign-up" && !agreedToTerms)}>
                {busy && <LoaderCircle className="animate-spin" aria-hidden="true" />}
                {busy ? "Please wait…" : mode === "sign-up" ? step === 1 ? "Continue" : "Create account" : useLink ? "Email me a login link" : "Sign in"}
                {mode === "sign-up" && step === 1 && <ArrowRight />}
              </Button>
              {mode === "sign-up" && step === 2 && <Button type="button" variant="ghost" className="w-full" disabled={busy || !agreedToTerms} onClick={() => void createAccount(true)}>Skip and create account</Button>}
              </motion.div>
              </AnimatePresence>
            </form>}
            {successMessage && <Button variant="outline" className="w-full" onClick={() => changeMode("sign-in")}>Back to sign in</Button>}
            <Dialog open={linkSent} onOpenChange={setLinkSent}>
              <DialogContent className="workspace-theme border-border bg-card text-card-foreground sm:max-w-md">
                <DialogHeader><DialogTitle>Check your inbox for your login link</DialogTitle><DialogDescription>If an account exists for {email.trim()}, we've sent a login link. Open it on this device to sign in. It can take a minute to arrive, so check your spam folder too.</DialogDescription></DialogHeader>
                <DialogFooter><Button onClick={() => setLinkSent(false)}>OK</Button></DialogFooter>
              </DialogContent>
            </Dialog>
          </CardContent>
        </Card>
      </div>
    </main>
  );
};

export default Auth;