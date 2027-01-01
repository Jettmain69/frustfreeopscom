import { professionalWording } from "@/lib/member-wording";
import { useState } from "react";
import { LoaderCircle, PauseCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { callSettings } from "@/lib/account-settings";

/** The only screen a member sees while their account is deactivated: reactivate, or sign out. The database refuses their new activity until then. */
export function AccountDeactivated({ since, onReactivated }: { since: string; onReactivated: () => Promise<void> }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const reactivate = async () => {
    setBusy(true); setError("");
    try { await callSettings("reactivate"); await onReactivated(); }
    catch (e) { setError(e instanceof Error ? e.message : "Your account could not be reactivated. Please try again."); }
    setBusy(false);
  };
  return <main className="workspace-theme flex min-h-screen items-center justify-center bg-background px-6 text-foreground">
    <div className="w-full max-w-md rounded-lg border border-border bg-card p-8 text-center">
      <PauseCircle className="mx-auto h-10 w-10 text-primary" aria-hidden="true" />
      <h1 className="mt-4 text-2xl font-semibold">Your account is deactivated</h1>
      <p className="mt-3 text-sm leading-6 text-muted-foreground">You deactivated it on {new Date(since).toLocaleDateString(undefined, { dateStyle: "long" })}. Everything is still here: your projects, messages, ratings and balances. Reactivate to pick up where you left off.</p>
      {error && <p role="alert" className="mt-3 text-sm text-destructive">{professionalWording(error)}</p>}
      <div className="mt-6 flex flex-wrap justify-center gap-2">
        <Button disabled={busy} onClick={() => void reactivate()}>{busy && <LoaderCircle className="animate-spin" aria-hidden="true" />}Reactivate my account</Button>
        <Button variant="outline" disabled={busy} onClick={() => void supabase.auth.signOut({ scope: "local" })}>Sign out</Button>
      </div>
    </div>
  </main>;
}
