import { professionalWording } from "@/lib/member-wording";
import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { LoaderCircle, PartyPopper } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { supabase } from "@/integrations/supabase/client";
import { TermsText } from "@/components/TermsText";
import { TERMS_DECLINED_MESSAGE, TERMS_HEADING, WELCOME } from "@/lib/terms";

/** Shown instead of the app until the member accepts; nothing behind it loads. */
export function TermsGate({ onAccepted }: { onAccepted: () => Promise<void> }) {
  const navigate = useNavigate();
  const [busy, setBusy] = useState<"accept" | "decline" | null>(null);
  const [error, setError] = useState("");

  const accept = async () => {
    setBusy("accept"); setError("");
    const { error: failed } = await supabase.rpc("accept_terms");
    if (failed) { setError("We could not save your acceptance. Please try again."); setBusy(null); return; }
    await onAccepted();
  };
  const decline = async () => {
    setBusy("decline");
    await supabase.auth.signOut({ scope: "local" });
    navigate("/auth", { replace: true, state: { notice: TERMS_DECLINED_MESSAGE } });
  };

  return <main className="workspace-theme flex min-h-screen items-center justify-center bg-background px-4 py-8 text-foreground">
    <div role="dialog" aria-modal="true" aria-labelledby="terms-title" className="flex max-h-[90vh] w-full max-w-2xl flex-col rounded-lg border border-border bg-card shadow-lg">
      <div className="border-b border-border p-6">
        <h1 id="terms-title" className="text-2xl font-semibold">{TERMS_HEADING}</h1>
        <p className="mt-2 text-sm text-muted-foreground">Please read and accept these terms to continue to FrustFreeOps. You can also read our <Link to="/privacy" target="_blank" rel="noopener noreferrer" className="text-primary underline underline-offset-4">Privacy Policy</Link>.</p>
      </div>
      <div tabIndex={0} aria-label="Terms of Service text" className="min-h-0 flex-1 overflow-y-auto p-6 focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"><TermsText /></div>
      <div className="border-t border-border p-6">
        {error && <p role="alert" className="mb-3 text-sm text-destructive">{professionalWording(error)}</p>}
        <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          <Button variant="outline" disabled={busy !== null} onClick={() => void decline()}>Decline</Button>
          <Button disabled={busy !== null} onClick={() => void accept()}>{busy === "accept" && <LoaderCircle className="animate-spin" />}Accept</Button>
        </div>
      </div>
    </div>
  </main>;
}

/** One-time welcome, shown right after the terms are accepted. */
export function WelcomeDialog({ onClose }: { role?: string | null; onClose: () => void }) {
  return <Dialog open onOpenChange={open => { if (!open) onClose(); }}>
    <DialogContent className="workspace-theme border-border bg-card text-card-foreground">
      <DialogHeader>
        <span className="mb-2 flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10 text-primary"><PartyPopper className="h-5 w-5" aria-hidden="true" /></span>
        <DialogTitle className="text-2xl">{WELCOME.title}</DialogTitle>
        <DialogDescription className="text-base font-medium text-primary">{WELCOME.tagline}</DialogDescription>
      </DialogHeader>
      <div className="space-y-3 text-sm leading-6 text-muted-foreground">{WELCOME.paragraphs.map(p => <p key={p}>{p}</p>)}</div>
      <DialogFooter><Button onClick={onClose}>Get started</Button></DialogFooter>
    </DialogContent>
  </Dialog>;
}
