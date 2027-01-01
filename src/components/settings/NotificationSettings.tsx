import { professionalWording } from "@/lib/member-wording";
import { useState } from "react";
import type { FormEvent } from "react";
import { Lock } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { toast } from "@/hooks/use-toast";
import { useAuth } from "@/contexts/auth-context";
import { PushSettings } from "@/components/app/PushSettings";
import { CHANNELS, MANDATORY_NOTICES, visibleNotificationGroups, type AccountSettingsData } from "@/lib/account-settings";
import type { RunSettings } from "@/hooks/use-account-settings";
import { FormActions, FormError, SettingsCard, errorMessage } from "./SettingsShared";

export function NotificationSettings({ data, run }: { data: AccountSettingsData; run: RunSettings }) {
  const { refreshProfile } = useAuth();
  const queryClient = useQueryClient();
  const saved = data.notifications;
  const [form, setForm] = useState(saved);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const dirty = JSON.stringify(form) !== JSON.stringify(saved);
  const groups = visibleNotificationGroups(data.account.roles);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true); setError("");
    try {
      const next = await run("save_notifications", form);
      setForm(next.notifications);
      await Promise.all([refreshProfile(), queryClient.invalidateQueries({ queryKey: ["notifications"] })]);
      toast({ title: "Notification choices saved", description: "They apply to notifications from now on." });
    } catch (err) { setError(errorMessage(err)); }
    setBusy(false);
  };
  const row = (id: string, label: string, help: string, checked: boolean, change: (v: boolean) => void) => <div key={id} className="flex items-start justify-between gap-4 py-3">
    <div className="min-w-0"><Label htmlFor={id} className="font-medium">{label}</Label><p className="mt-1 text-sm text-muted-foreground">{help}</p></div>
    <Switch id={id} checked={checked} disabled={busy} onCheckedChange={change} />
  </div>;
  return <div className="space-y-5">
    <form onSubmit={submit} className="space-y-5" noValidate>
      <SettingsCard id="channels" title="Delivery channels" description="How notifications reach you. A topic is delivered only on the channels that are on.">
        <div className="divide-y divide-border">{CHANNELS.map(c => row(`channel-${c.key}`, c.label, c.help, form.channels[c.key], v => setForm({ ...form, channels: { ...form.channels, [c.key]: v } })))}</div>
      </SettingsCard>
      {groups.map(g => <SettingsCard key={g.id} id={`notify-${g.id}`} title={g.title}>
        <div className="divide-y divide-border">{g.items.map(i => row(`topic-${i.key}`, i.label, i.help, form.categories[i.key] ?? true, v => setForm({ ...form, categories: { ...form.categories, [i.key]: v } })))}</div>
      </SettingsCard>)}
      <p className="text-sm text-muted-foreground">Switching a topic off stops its notifications only. Your messages, projects, transactions and wallet records stay exactly where they are.</p>
      <FormError>{professionalWording(error)}</FormError>
      <FormActions busy={busy} dirty={dirty} onCancel={() => { setForm(saved); setError(""); }} onReset={() => { setForm(saved); setError(""); }} />
    </form>
    <SettingsCard id="mandatory" title="Always sent" description="Security emails and essential transaction notices cannot be switched off.">
      <ul className="space-y-2">{MANDATORY_NOTICES.map(n => <li key={n} className="flex items-start gap-2 text-sm"><Lock className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />{n}</li>)}</ul>
    </SettingsCard>
    <div className="rounded-lg border border-border bg-card px-5 sm:px-6 [&>section]:mt-0 [&>section]:border-0"><PushSettings /></div>
  </div>;
}
