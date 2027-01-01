import { professionalWording } from "@/lib/member-wording";
import { useState } from "react";
import type { FormEvent } from "react";
import { LoaderCircle, Plus, X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { addSkillTag, MAX_SKILL_TAGS, skillSuggestions } from "@/lib/skill-tags";
import { useAiSuggestions } from "@/hooks/use-ai-suggestions";
import { AiSuggestionChips } from "@/components/app/AiSuggestionChips";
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
  const [tags, setTags] = useState<string[]>(profile?.skills ?? []);
  const [tagInput, setTagInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  // AI suggests skills from what is typed, the bio and the tags already added; the fixed list is only the fallback.
  const ai = useAiSuggestions("skill", tagInput, { context: [bio, tags.length ? `Skills so far: ${tags.join(", ")}` : ""].filter(Boolean).join(". "), exclude: tags });
  const addTag = (value: string) => {
    const result = addSkillTag(tags, value);
    setError(result.error);
    if (!result.error) { setTags(result.tags); setTagInput(""); }
    return result;
  };
  const reset = () => { setBio(profile?.bio ?? ""); setUrl(profile?.portfolio_url ?? ""); setYears(profile?.years_experience != null ? String(profile.years_experience) : ""); setTags(profile?.skills ?? []); setTagInput(""); setError(""); };
  const save = async (e: FormEvent) => {
    e.preventDefault();
    const y = years.trim() === "" ? null : Number(years);
    if (y !== null && (!Number.isInteger(y) || y < 0 || y > 60)) { setError("Years of experience must be a whole number from 0 to 60."); return; }
    if (url.trim() && !/^https?:\/\/\S+$/i.test(url.trim())) { setError("Enter a link starting with https://."); return; }
    const pending = addSkillTag(tags, tagInput);
    if (pending.error) { setError(pending.error); return; }
    setTags(pending.tags); setTagInput("");
    setBusy(true); setError("");
    const { error: err } = await supabase.rpc("save_professional_profile", { _bio: bio, _portfolio_url: url, _years: y, _skills: pending.tags });
    setBusy(false);
    if (err) { setError(err.message); return; }
    await refreshProfile();
    toast({ title: "Professional profile saved" });
  };
  return <section className="mt-8 border-y border-border py-6" aria-labelledby="pro-profile-heading">
    <h2 id="pro-profile-heading" className="text-xl font-semibold">Professional profile</h2>
    <p className="mt-2 text-sm text-muted-foreground">Shown on your public professional profile and in the Professionals directory.</p>
    <form onSubmit={save} className="mt-4 space-y-4">
      {error && <p role="alert" className="text-sm text-destructive">{professionalWording(error)}</p>}
      <div className="space-y-2"><Label htmlFor="pp-bio">Short bio</Label><Textarea id="pp-bio" rows={3} maxLength={500} value={bio} onChange={e => setBio(e.target.value)} /><p className="text-xs text-muted-foreground">{bio.length}/500</p></div>
      <div className="space-y-2"><Label htmlFor="pp-url">Portfolio / Google Drive link</Label><Input id="pp-url" type="url" placeholder="https://" value={url} onChange={e => setUrl(e.target.value)} /></div>
      <div className="space-y-2"><Label htmlFor="pp-years">Years of experience</Label><Input id="pp-years" type="number" min={0} max={60} className="w-32" value={years} onChange={e => setYears(e.target.value)} /></div>
      <div className="space-y-2"><Label htmlFor="pp-tag">Skill tags</Label>
        <p className="text-xs text-muted-foreground">What are you a professional in? Add up to {MAX_SKILL_TAGS} tags.</p>
        {tags.length > 0 && <ul className="flex flex-wrap gap-2" aria-label="Your skill tags">{tags.map(t => <li key={t}><Badge variant="secondary" className="gap-1 pr-1">{t}<button type="button" className="rounded-full p-0.5 hover:bg-background" aria-label={`Remove ${t}`} onClick={() => setTags(tags.filter(x => x !== t))}><X className="h-3 w-3" /></button></Badge></li>)}</ul>}
        <div className="flex gap-2"><Input id="pp-tag" maxLength={40} placeholder="e.g. Video Editor" value={tagInput} onChange={e => setTagInput(e.target.value)} onKeyDown={e => { if (e.key === "Enter") { e.preventDefault(); addTag(tagInput); } }} /><Button type="button" variant="outline" onClick={() => addTag(tagInput)}><Plus />Add</Button></div>
        <AiSuggestionChips add label="Suggested skills" suggestions={ai.failed ? skillSuggestions(tags, tagInput) : ai.suggestions} loading={ai.loading} onPick={addTag} />
      </div>
      <div className="flex flex-wrap gap-2"><Button type="submit" disabled={busy}>{busy && <LoaderCircle className="animate-spin" />}{busy ? "Saving…" : "Save Changes"}</Button><Button type="button" variant="outline" disabled={busy} onClick={reset}>Cancel</Button><Button type="button" variant="ghost" disabled={busy} onClick={reset}>Reset</Button></div>
    </form>
  </section>;
}
