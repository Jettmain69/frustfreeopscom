import { useState } from "react";
import { useLocation } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/auth-context";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { COUNTRIES } from "@/lib/signup";

const PUBLIC_PATHS = ["/", "/about", "/auth", "/reset-password", "/terms", "/privacy"];
/**
 * One-time prompt for accounts created before the country became mandatory. The saved country is locked:
 * complete_missing_country refuses any later change, and corrections go through Support.
 */
export function CountryPrompt() {
  const { user, profile, refreshProfile } = useAuth();
  const { pathname } = useLocation();
  const queryClient = useQueryClient();
  const [later, setLater] = useState(false), [country, setCountry] = useState(""), [busy, setBusy] = useState(false), [problem, setProblem] = useState("");
  const missing = Boolean(user && profile && !profile.country?.trim());
  if (!missing || later || PUBLIC_PATHS.includes(pathname) || pathname.startsWith("/explore")) return null;
  const save = async () => {
    setBusy(true); setProblem("");
    const { error } = await supabase.rpc("complete_missing_country", { _country: country });
    setBusy(false);
    if (error) { setProblem(error.message); return; }
    await refreshProfile?.();
    void queryClient.invalidateQueries({ queryKey: ["connecting-overview"] });
  };
  return (
    <Dialog open onOpenChange={open => { if (!open) setLater(true); }}>
      <DialogContent className="workspace-theme border-border bg-card text-card-foreground sm:max-w-md">
        <DialogHeader><DialogTitle>Which country are you in?</DialogTitle><DialogDescription>Your account was created before this was required. Your country places you on the Connecting globe. Only the country is shown, never an address. It cannot be changed afterwards; for a correction, contact Support.</DialogDescription></DialogHeader>
        <div className="space-y-2">
          <Label htmlFor="missing-country">Country</Label>
          <select id="missing-country" value={country} disabled={busy} onChange={e => setCountry(e.target.value)} className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
            <option value="" disabled>Select your country</option>
            {COUNTRIES.map(c => <option key={c.code} value={c.code}>{c.name}</option>)}
          </select>
          {problem && <p role="alert" className="text-sm text-destructive">{problem}</p>}
        </div>
        <DialogFooter><Button variant="outline" disabled={busy} onClick={() => setLater(true)}>Not now</Button><Button disabled={busy || !country} onClick={() => void save()}>{busy ? "Saving…" : "Save country"}</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
