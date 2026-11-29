import { useState } from "react";
import type { FormEvent } from "react";
import { Link } from "react-router-dom";
import { Check, LoaderCircle, ShieldCheck } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/auth-context";
import { clientOnboardingStep } from "@/lib/reputation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

const STEPS = ["Sign Up", "Log In", "Identity Verification", "Profile Setup", "Post a Task"];

export function ClientOnboarding() {
  const { profile, refreshProfile } = useAuth();
  const [name, setName] = useState(profile?.business_name ?? "");
  const [needs, setNeeds] = useState(profile?.typical_needs ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  if (!profile) return null;
  const step = clientOnboardingStep(profile);
  const current = step === "verify" ? 2 : 3;

  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (name.trim().length < 2) return setError("Enter your business name.");
    if (needs.trim().length < 3) return setError("Tell us what you usually need done.");
    setBusy(true); setError("");
    const { error } = await supabase.rpc("save_client_profile", { _business_name: name, _typical_needs: needs });
    setBusy(false);
    if (error) return setError(error.message || "Your profile could not be saved.");
    await refreshProfile();
  };

  return (
    <div className="mx-auto max-w-2xl">
      <ol className="mb-8 flex flex-wrap gap-2" aria-label="Onboarding steps">
        {STEPS.map((s, i) => (
          <li key={s} aria-current={i === current ? "step" : undefined} className={cn("inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium", i < current ? "border-primary bg-primary/15 text-primary" : i === current ? "border-primary text-foreground" : "border-border text-muted-foreground")}>
            {i < current ? <Check className="h-3 w-3" aria-hidden="true" /> : <span>{i + 1}.</span>}{s}
          </li>))}
      </ol>
      {step === "verify" ? (
        <div className="rounded-lg border border-border bg-card p-6">
          <h2 className="text-2xl font-semibold">Verify your identity</h2>
          <p className="mt-2 text-sm text-muted-foreground">{profile.identity_verification_status === "pending_review" ? "Your documents are being reviewed. You'll continue to profile setup once you're verified." : "Before you can set up your profile and post tasks, upload your identity document for review."}</p>
          <Button asChild className="mt-5"><Link to="/settings"><ShieldCheck aria-hidden="true" />{profile.identity_verification_status === "pending_review" ? "View verification status" : "Start identity verification"}</Link></Button>
        </div>
      ) : (
        <form onSubmit={save} className="space-y-4 rounded-lg border border-border bg-card p-6">
          <h2 className="text-2xl font-semibold">Set up your profile</h2>
          <div className="space-y-2"><Label htmlFor="business-name">Business name</Label><Input id="business-name" value={name} onChange={e => setName(e.target.value)} maxLength={120} /></div>
          <div className="space-y-2"><Label htmlFor="typical-needs">What do you usually need done?</Label><Textarea id="typical-needs" value={needs} onChange={e => setNeeds(e.target.value)} maxLength={1000} rows={4} /></div>
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          <Button type="submit" disabled={busy}>{busy && <LoaderCircle className="animate-spin" aria-hidden="true" />}Save and continue</Button>
        </form>
      )}
    </div>
  );
}
