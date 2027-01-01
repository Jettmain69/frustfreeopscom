import { professionalWording } from "@/lib/member-wording";
import { useState } from "react";
import type { FormEvent } from "react";
import { Eye, EyeOff, KeyRound, Monitor, Smartphone } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "@/hooks/use-toast";
import { TwoFactorSettings } from "@/components/app/TwoFactorSettings";
import { LoginSessionsSettings } from "@/components/app/LoginSessionsSettings";
import { describeLoginDevice } from "@/lib/login-sessions";
import { countryLabel, passwordError, type AccountSettingsData } from "@/lib/account-settings";
import { FormActions, FormError, SettingsCard } from "./SettingsShared";

const PROVIDER_NAMES: Record<string, string> = { google: "Google", apple: "Apple", azure: "Microsoft", lovable: "Lovable" };
const blank = { current: "", next: "", confirm: "" };
const when = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" });

function PasswordCard({ data }: { data: AccountSettingsData }) {
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(blank);
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const social = data.security.providers.filter(p => p !== "email" && p !== "phone").map(p => PROVIDER_NAMES[p] ?? p);
  const close = () => { setOpen(false); setForm(blank); setError(""); setShow(false); };
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!form.current) { setError("Enter your current password."); return; }
    const problem = passwordError(form.next);
    if (problem) { setError(problem); return; }
    if (form.next !== form.confirm) { setError("The new passwords do not match."); return; }
    if (form.next === form.current) { setError("Choose a password you are not already using."); return; }
    setBusy(true); setError("");
    const { error: failed } = await supabase.auth.updateUser({ password: form.next, current_password: form.current });
    setBusy(false);
    if (failed) { setError(/current|invalid|incorrect|wrong/i.test(failed.message) ? "Your current password is not correct." : /weak|pwned|leaked|compromised/i.test(failed.message) ? "That password is too easy to guess or has appeared in a data leak. Choose another." : failed.message); return; }
    close();
    toast({ title: "Password changed", description: "Use your new password the next time you sign in." });
  };
  const sendLink = async () => {
    if (!data.personal.email) return;
    setBusy(true); setError("");
    const { error: failed } = await supabase.auth.resetPasswordForEmail(data.personal.email, { redirectTo: `${window.location.origin}/reset-password` });
    setBusy(false);
    if (failed) setError(/rate|seconds|wait/i.test(failed.message) ? "Please wait a minute before asking for another link." : failed.message);
    else toast({ title: "Link sent", description: `Open the email we sent to ${data.personal.email} to set a password.` });
  };
  const field = (id: keyof typeof blank, label: string, autoComplete: string) => <div className="space-y-2"><Label htmlFor={`password-${id}`}>{label}</Label><Input id={`password-${id}`} type={show ? "text" : "password"} autoComplete={autoComplete} maxLength={72} required value={form[id]} onChange={e => setForm({ ...form, [id]: e.target.value })} /></div>;
  if (!data.security.has_password) return <SettingsCard id="password" title="Password" description={`You sign in with ${social.join(" or ") || "a sign-in provider"}, so this account has no FrustFreeOps password. Your password is managed by that provider.`}>
    <p className="text-sm text-muted-foreground">If you would also like to sign in with an email and password, we can email you a link to set one.</p>
    <FormError>{professionalWording(error)}</FormError>
    <Button className="mt-3" variant="outline" disabled={busy || !data.personal.email} onClick={() => void sendLink()}><KeyRound />Email me a link to set a password</Button>
  </SettingsCard>;
  return <SettingsCard id="password" title="Password" description="Changing your password needs your current one. Other devices stay signed in unless you log them out below.">
    {!open ? <Button variant="outline" onClick={() => setOpen(true)}><KeyRound />Change password</Button> : <form onSubmit={submit} className="max-w-md space-y-4" noValidate>
      {field("current", "Current password", "current-password")}
      {field("next", "New password", "new-password")}
      <p className="text-xs text-muted-foreground">At least 8 characters, with a lower-case letter, an upper-case letter and a number.</p>
      {field("confirm", "Confirm new password", "new-password")}
      <Button type="button" variant="ghost" size="sm" onClick={() => setShow(s => !s)}>{show ? <EyeOff /> : <Eye />}{show ? "Hide passwords" : "Show passwords"}</Button>
      <FormError>{professionalWording(error)}</FormError>
      <FormActions busy={busy} dirty={Boolean(form.current || form.next || form.confirm)} onCancel={close} onReset={() => { setForm(blank); setError(""); }} />
    </form>}
  </SettingsCard>;
}

function LoginActivityCard({ data }: { data: AccountSettingsData }) {
  const rows = data.security.login_activity;
  return <SettingsCard id="login-activity" title="Recent login activity" description="Each sign-in recorded for your account since this history was switched on. Earlier sign-ins are not shown because they were never recorded.">
    {rows.length === 0 ? <p className="rounded-md border border-dashed border-border p-4 text-sm text-muted-foreground">No sign-ins have been recorded yet. The next time you sign in, it will appear here.</p> : <ul className="divide-y divide-border">{rows.map(r => {
      const device = describeLoginDevice(r.user_agent ?? "");
      const Icon = device.mobile ? Smartphone : Monitor;
      return <li key={r.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm">
        <span className="flex min-w-0 items-center gap-3"><Icon className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" /><span className="min-w-0"><span className="block font-medium">{device.name}{r.is_current && <Badge className="ml-2">This session</Badge>}</span><span className="block text-xs text-muted-foreground">Location: {countryLabel(r.country) ?? "Unavailable"}</span></span></span>
        <time className="text-muted-foreground" dateTime={r.signed_in_at}>{when.format(new Date(r.signed_in_at))}</time>
      </li>;
    })}</ul>}
  </SettingsCard>;
}

export function SecuritySettings({ data }: { data: AccountSettingsData }) {
  return <div className="space-y-5">
    <PasswordCard data={data} />
    <div className="rounded-lg border border-border bg-card px-5 sm:px-6 [&>section]:mt-0 [&>section]:border-0"><TwoFactorSettings /></div>
    <div className="rounded-lg border border-border bg-card px-5 sm:px-6 [&>section]:mt-0 [&>section]:border-0"><LoginSessionsSettings /></div>
    <LoginActivityCard data={data} />
  </div>;
}
