import { useState } from "react";
import type { FormEvent } from "react";
import { LoaderCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/auth-context";
import { toast } from "@/hooks/use-toast";

export function ProfessionalProfileForm() {
  const { profile, refreshProfile } = useAuth();
  const [bio, setBio] = useState(profile?.bio ?? "");
  const [url, setUrl] = useState(profile?.portfolio_url ?? "");
  const [years, setYears] = useState(profile?.years_experience != null ? String(profile.years_experience) : "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const save = async (e: FormEvent) => {
    e.preventDefault();
    const y = years.trim() === "" ? null : Number(years);
    if (y !== null && (!Number.isInteger(y) || y < 0 || y > 60)) { setError("Years of experience must be a whole number from 0 to 60."); return; }
    if (url.trim() && !/^https?:\/\/\S+$/i.test(url.trim())) { setError("Enter a link starting with https://."); return; }
    setBusy(true); setError("");
    const { error: err } = await supabase.rpc("save_professional_profile", { _bio: bio, _portfolio_url: url, _years: y });
    setBusy(false);
    if (err) { setError(err.message); return; }
    await refreshProfile();
    toast({ title: "Professional profile saved" });
  };
  return <section className="mt-8 border-y border-border py-6" aria-labelledby="pro-profile-heading">
    <h2 id="pro-profile-heading" className="text-xl font-semibold">Professional profile</h2>
    <p className="mt-2 text-sm text-muted-foreground">Shown on your public worker profile and in the Workers directory.</p>
    <form onSubmit={save} className="mt-4 space-y-4">
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      <div className="space-y-2"><Label htmlFor="pp-bio">Short bio</Label><Textarea id="pp-bio" rows={3} maxLength={500} value={bio} onChange={e => setBio(e.target.value)} /><p className="text-xs text-muted-foreground">{bio.length}/500</p></div>
      <div className="space-y-2"><Label htmlFor="pp-url">Portfolio / Google Drive link</Label><Input id="pp-url" type="url" placeholder="https://" value={url} onChange={e => setUrl(e.target.value)} /></div>
      <div className="space-y-2"><Label htmlFor="pp-years">Years of experience</Label><Input id="pp-years" type="number" min={0} max={60} className="w-32" value={years} onChange={e => setYears(e.target.value)} /></div>
      <Button type="submit" disabled={busy}>{busy && <LoaderCircle className="animate-spin" />}Save profile</Button>
    </form>
  </section>;
}
