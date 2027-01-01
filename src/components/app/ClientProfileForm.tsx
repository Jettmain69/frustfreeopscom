import { professionalWording } from "@/lib/member-wording";
import { useState } from "react";
import type { FormEvent } from "react";
import { LoaderCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/auth-context";
import { toast } from "@/hooks/use-toast";
import { CLIENT_INDUSTRIES, CLIENT_PROFILE_COMPLETE_MESSAGE, CLIENT_PROFILE_LIMITS as L, clientProfileCompletion, clientProfileError } from "@/lib/client-profile";
import { ClientCompletionTracker } from "@/components/app/ProfileCompletion";

/** The client's business details in Settings, with the completion tracker for what is saved. */
export function ClientProfileForm() {
  const { profile, refreshProfile } = useAuth();
  const [form, setForm] = useState({ business_name: profile?.business_name ?? "", industry: profile?.industry ?? "", business_description: profile?.business_description ?? "", typical_needs: profile?.typical_needs ?? "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const set = (key: keyof typeof form, value: string) => setForm(old => ({ ...old, [key]: value }));
  const reset = () => { setForm({ business_name: profile?.business_name ?? "", industry: profile?.industry ?? "", business_description: profile?.business_description ?? "", typical_needs: profile?.typical_needs ?? "" }); setError(""); };
  const save = async (e: FormEvent) => {
    e.preventDefault();
    const problem = clientProfileError(form);
    if (problem) { setError(problem); return; }
    setBusy(true); setError("");
    const { error: failed } = await supabase.rpc("save_client_profile_details", { _business_name: form.business_name, _industry: form.industry, _business_description: form.business_description, _typical_needs: form.typical_needs });
    setBusy(false);
    if (failed) { setError(failed.message || "Your profile could not be saved."); return; }
    await refreshProfile();
    const { percent } = clientProfileCompletion(form);
    toast(percent === 100 ? { title: "Profile saved", description: CLIENT_PROFILE_COMPLETE_MESSAGE } : { title: "Profile saved", description: `Your profile is now ${percent}% complete.` });
  };
  return <section id="client-profile" className="mt-8 scroll-mt-20 border-y border-border py-6" aria-labelledby="client-profile-heading">
    <h2 id="client-profile-heading" className="text-xl font-semibold">Business profile</h2>
    <p className="mt-1 text-sm text-muted-foreground">Professionals assigned to your tasks see these details. Identity verification is separate and is not part of this.</p>
    <div className="mt-5 grid gap-6 lg:grid-cols-[minmax(0,1fr)_18rem]">
      <form onSubmit={save} className="space-y-4">
        <div className="space-y-2"><Label htmlFor="client-name">Business or individual name</Label><Input id="client-name" value={form.business_name} maxLength={L.nameMax} onChange={e => set("business_name", e.target.value)} /></div>
        <div className="space-y-2"><Label htmlFor="client-industry">Industry</Label>
          <Select value={form.industry} onValueChange={v => set("industry", v)}><SelectTrigger id="client-industry"><SelectValue placeholder="Choose your industry" /></SelectTrigger>
            <SelectContent>{[...CLIENT_INDUSTRIES, ...(form.industry && !(CLIENT_INDUSTRIES as readonly string[]).includes(form.industry) ? [form.industry] : [])].map(i => <SelectItem key={i} value={i}>{i}</SelectItem>)}</SelectContent></Select></div>
        <div className="space-y-2"><Label htmlFor="client-description">Business description</Label><Textarea id="client-description" rows={4} maxLength={L.descriptionMax} value={form.business_description} onChange={e => set("business_description", e.target.value)} placeholder="What you or your business does, and who for." /><p className="text-xs text-muted-foreground">At least {L.descriptionMin} characters to count towards your profile.</p></div>
        <div className="space-y-2"><Label htmlFor="client-needs">Typical outsourcing requirements</Label><Textarea id="client-needs" rows={4} maxLength={L.needsMax} value={form.typical_needs} onChange={e => set("typical_needs", e.target.value)} placeholder="The kind of work you usually need done, how often, and any tools you use." /><p className="text-xs text-muted-foreground">At least {L.needsMin} characters to count towards your profile.</p></div>
        {error && <p role="alert" className="text-sm text-destructive">{professionalWording(error)}</p>}
        <div className="flex flex-wrap gap-2"><Button type="submit" disabled={busy}>{busy && <LoaderCircle className="animate-spin" aria-hidden="true" />}{busy ? "Saving…" : "Save Changes"}</Button><Button type="button" variant="outline" disabled={busy} onClick={reset}>Cancel</Button><Button type="button" variant="ghost" disabled={busy} onClick={reset}>Reset</Button></div>
      </form>
      <ClientCompletionTracker profile={profile} className="self-start" />
    </div>
  </section>;
}
