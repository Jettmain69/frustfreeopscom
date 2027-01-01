import { professionalWording } from "@/lib/member-wording";
import { useState } from "react";
import type { FormEvent } from "react";
import { UserX } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Switch } from "@/components/ui/switch";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { toast } from "@/hooks/use-toast";
import { useAuth } from "@/contexts/auth-context";
import { UserAvatar } from "@/components/app/UserAvatar";
import type { AccountSettingsData } from "@/lib/account-settings";
import type { RunSettings } from "@/hooks/use-account-settings";
import { FormActions, FormError, SettingsCard, errorMessage } from "./SettingsShared";

type Props = { data: AccountSettingsData; run: RunSettings };
const day = new Intl.DateTimeFormat(undefined, { dateStyle: "medium" });

function VisibilityCard({ data, run }: Props) {
  const { refreshProfile } = useAuth();
  const p = data.privacy;
  const saved = { profile_visibility: p.profile_visibility, show_online_status: p.show_online_status, show_work_history: p.show_work_history, usage_analytics: p.usage_analytics };
  const [form, setForm] = useState(saved);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const dirty = JSON.stringify(form) !== JSON.stringify(saved);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true); setError("");
    try { await run("save_privacy", form); await refreshProfile(); toast({ title: "Privacy choices saved" }); }
    catch (err) { setError(errorMessage(err)); }
    setBusy(false);
  };
  const toggle = (key: "show_online_status" | "show_work_history" | "usage_analytics", label: string, help: string) => <div className="flex items-start justify-between gap-4 py-3">
    <div className="min-w-0"><Label htmlFor={`privacy-${key}`} className="font-medium">{label}</Label><p className="mt-1 text-sm text-muted-foreground">{help}</p></div>
    <Switch id={`privacy-${key}`} checked={form[key]} disabled={busy} onCheckedChange={v => setForm({ ...form, [key]: v })} />
  </div>;
  return <form onSubmit={submit} className="space-y-5" noValidate>
    <SettingsCard id="visibility" title="Profile visibility" description="Choose who can open your profile and find you.">
      <RadioGroup value={form.profile_visibility} onValueChange={v => setForm({ ...form, profile_visibility: v as "public" | "restricted" })} className="gap-3">
        <Label htmlFor="visibility-public" className="flex cursor-pointer items-start gap-3 rounded-md border border-border p-4"><RadioGroupItem id="visibility-public" value="public" className="mt-0.5" /><span><span className="block font-medium">Public profile</span><span className="mt-1 block text-sm font-normal text-muted-foreground">Any signed-in member can open your profile, and you can appear in Browse Rated Professionals and other lists.</span></span></Label>
        <Label htmlFor="visibility-restricted" className="flex cursor-pointer items-start gap-3 rounded-md border border-border p-4"><RadioGroupItem id="visibility-restricted" value="restricted" className="mt-0.5" /><span><span className="block font-medium">Restricted profile</span><span className="mt-1 block text-sm font-normal text-muted-foreground">Only people you already share a project, application, interest or quotation conversation with, and the FrustFreeOps team, can open your profile. You are left out of Browse Rated Professionals and other member lists.</span></span></Label>
      </RadioGroup>
    </SettingsCard>
    <SettingsCard id="online-activity" title="Online activity" description="Controls the green dot and “last seen” time other members see.">
      {toggle("show_online_status", "Show when I was last active", "When off, other members see no online dot or last-seen time for you on task cards, profiles and projects. Our team can still see it.")}
    </SettingsCard>
    <SettingsCard id="privacy-preferences" title="Privacy preferences" description="Each switch changes what FrustFreeOps shows or records. Consent, payment and dispute records are kept regardless, as the law and our Terms require.">
      <div className="divide-y divide-border">
        {toggle("show_work_history", "Show my past projects on my profile", "When off, the list of projects you worked on is hidden from other members. Your rating and reviews stay visible.")}
        {toggle("usage_analytics", "Include me in journey statistics", "When off, FrustFreeOps does not record the anonymous step counters (such as “opened a task preview”) for your signed-in visits.")}
      </div>
    </SettingsCard>
    <FormError>{professionalWording(error)}</FormError>
    <FormActions busy={busy} dirty={dirty} onCancel={() => { setForm(saved); setError(""); }} onReset={() => { setForm(saved); setError(""); }} />
  </form>;
}

function BlockedCard({ data, run }: Props) {
  const queryClient = useQueryClient();
  const [target, setTarget] = useState<AccountSettingsData["privacy"]["blocked"][number] | null>(null);
  const [busy, setBusy] = useState(false);
  const unblock = async () => {
    if (!target) return;
    setBusy(true);
    try { await run("unblock", { user_id: target.user_id }); await queryClient.invalidateQueries({ queryKey: ["open-task-board"] }); toast({ title: "Account unblocked", description: `${target.name} can find and contact you again.` }); }
    catch (err) { toast({ title: "Could not unblock", description: errorMessage(err), variant: "destructive" }); }
    setBusy(false); setTarget(null);
  };
  return <SettingsCard id="blocked" title="Blocked accounts" description="A blocked member cannot find you in lists, open your profile, or start new interest, applications or quotation messages with you, and you cannot with them. Projects, disputes and payments you already share keep working. Block someone from their profile.">
    {data.privacy.blocked.length === 0 ? <p className="rounded-md border border-dashed border-border p-4 text-sm text-muted-foreground">You have not blocked anyone.</p> : <ul className="divide-y divide-border">{data.privacy.blocked.map(b => <li key={b.user_id} className="flex flex-wrap items-center justify-between gap-3 py-3">
      <span className="flex min-w-0 items-center gap-3"><UserAvatar name={b.name} path={b.avatar_url} className="h-9 w-9" /><span className="min-w-0"><span className="block break-words text-sm font-medium">{b.name}</span><span className="block text-xs text-muted-foreground">Blocked {day.format(new Date(b.blocked_at))}</span></span></span>
      <Button size="sm" variant="outline" disabled={busy} onClick={() => setTarget(b)}><UserX />Unblock</Button>
    </li>)}</ul>}
    <AlertDialog open={target !== null} onOpenChange={o => { if (!o && !busy) setTarget(null); }}>
      <AlertDialogContent className="workspace-theme"><AlertDialogHeader><AlertDialogTitle>Unblock {target?.name}?</AlertDialogTitle><AlertDialogDescription>They will be able to find your profile and contact you about projects again.</AlertDialogDescription></AlertDialogHeader>
        <AlertDialogFooter><AlertDialogCancel disabled={busy}>Keep blocked</AlertDialogCancel><AlertDialogAction disabled={busy} onClick={e => { e.preventDefault(); void unblock(); }}>Unblock</AlertDialogAction></AlertDialogFooter></AlertDialogContent>
    </AlertDialog>
  </SettingsCard>;
}

export function PrivacySettings({ data, run }: Props) {
  return <div className="space-y-5"><VisibilityCard data={data} run={run} /><BlockedCard data={data} run={run} /></div>;
}
