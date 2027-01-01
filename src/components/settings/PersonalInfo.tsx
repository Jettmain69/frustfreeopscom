import { professionalWording } from "@/lib/member-wording";
import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { LoaderCircle, MapPin, Pencil, Plus, Star, Trash2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/auth-context";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { toast } from "@/hooks/use-toast";
import { AvatarUpload } from "@/components/app/UserAvatar";
import { ClientProfileForm } from "@/components/app/ClientProfileForm";
import { ProfessionalProfileForm } from "@/components/app/ProfessionalProfileForm";
import { WorkerCompletionTracker } from "@/components/app/ProfileCompletion";
import { COUNTRIES } from "@/lib/signup";
import { DIAL_CODES, addressError, countryLabel, emailSchema, formatAddress, mobileNumber, nameError, type AccountSettingsData, type Address } from "@/lib/account-settings";
import type { RunSettings } from "@/hooks/use-account-settings";
import { FormActions, FormError, Row, SettingsCard, errorMessage } from "./SettingsShared";

type Props = { data: AccountSettingsData; run: RunSettings };
const RESEND_SECONDS = 60;

/** Seconds left before another code may be requested. */
function useCooldown() {
  const [until, setUntil] = useState(0);
  const [, tick] = useState(0);
  useEffect(() => { if (until <= Date.now()) return; const t = window.setInterval(() => tick(n => n + 1), 1000); return () => window.clearInterval(t); }, [until]);
  return { left: Math.max(0, Math.ceil((until - Date.now()) / 1000)), start: () => setUntil(Date.now() + RESEND_SECONDS * 1000) };
}
const codeField = (id: string, value: string, set: (v: string) => void) => <Input id={id} className="w-40 tracking-widest" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={value} onChange={e => set(e.target.value.replace(/\D/g, ""))} />;

function NameCard({ data, run }: Props) {
  const { refreshProfile } = useAuth();
  const saved = { first: data.personal.first_name ?? "", last: data.personal.last_name ?? "" };
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState(saved);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const dirty = form.first !== saved.first || form.last !== saved.last;
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const problem = nameError(form.first, form.last);
    if (problem) { setError(problem); return; }
    setBusy(true); setError("");
    try { await run("save_name", { first_name: form.first, last_name: form.last }); await refreshProfile(); setEditing(false); toast({ title: "Name saved", description: "Your name is updated across FrustFreeOps." }); }
    catch (err) { setError(errorMessage(err)); }
    setBusy(false);
  };
  return <SettingsCard id="name" title="Name" description="Shown to the people you work with and on your profile.">
    {!editing ? <div className="flex flex-wrap items-center justify-between gap-3"><p className="font-medium">{[saved.first, saved.last].filter(Boolean).join(" ") || "Not set yet"}</p><Button variant="outline" size="sm" onClick={() => { setForm(saved); setError(""); setEditing(true); }}><Pencil />Edit name</Button></div>
      : <form onSubmit={submit} className="space-y-4" noValidate>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2"><Label htmlFor="first-name">First name</Label><Input id="first-name" autoComplete="given-name" maxLength={60} required value={form.first} onChange={e => setForm({ ...form, first: e.target.value })} /></div>
          <div className="space-y-2"><Label htmlFor="last-name">Last name</Label><Input id="last-name" autoComplete="family-name" maxLength={60} required value={form.last} onChange={e => setForm({ ...form, last: e.target.value })} /></div>
        </div>
        <FormError>{professionalWording(error)}</FormError>
        <FormActions busy={busy} dirty={dirty} onCancel={() => { setForm(saved); setError(""); setEditing(false); }} onReset={() => { setForm(saved); setError(""); }} />
      </form>}
  </SettingsCard>;
}

const emailProblem = (message: string) => /already|registered|exists/i.test(message) ? "That email address is already used by another account."
  : /rate|seconds|too many|wait/i.test(message) ? "Please wait a minute before asking for another code."
  : /same|different/i.test(message) ? "That is already your email address." : message || "The email could not be changed. Please try again.";

function EmailCard({ data, run }: Props) {
  const { refreshProfile } = useAuth();
  const current = data.personal.email ?? "";
  const pending = data.personal.pending_email;
  const [open, setOpen] = useState(false);
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [currentCode, setCurrentCode] = useState("");
  const [needCurrent, setNeedCurrent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const cooldown = useCooldown();
  const target = pending ?? "";
  const send = async (address: string) => {
    const parsed = emailSchema.safeParse(address);
    if (!parsed.success) { setError("Enter a valid email address."); return; }
    if (parsed.data === current.toLowerCase()) { setError("That is already your email address."); return; }
    setBusy(true); setError("");
    const { error: failed } = await supabase.auth.updateUser({ email: parsed.data }, { emailRedirectTo: `${window.location.origin}/settings?section=personal` });
    if (failed) setError(emailProblem(failed.message));
    else { cooldown.start(); setCode(""); setCurrentCode(""); setNeedCurrent(false); setOpen(false); await run("get").catch(() => undefined); toast({ title: "Verification code sent", description: `Check ${parsed.data} for a 6-digit code. Your current email stays active until you confirm it.` }); }
    setBusy(false);
  };
  const confirm = async (which: "new" | "current") => {
    const token = which === "new" ? code : currentCode;
    if (!/^\d{6}$/.test(token)) { setError("Enter the 6-digit code from the email."); return; }
    setBusy(true); setError("");
    const { error: failed } = await supabase.auth.verifyOtp({ email: which === "new" ? target : current, token, type: "email_change" });
    if (failed) { setError(/expired/i.test(failed.message) ? "That code has expired or is not correct. Send a new code and try again." : "That code is not correct. Check the email and try again."); setBusy(false); return; }
    try {
      const next = await run("sync_contact");
      await refreshProfile();
      if (next.personal.pending_email) { setNeedCurrent(true); toast({ title: "One more step", description: `We also sent a code to ${current}. Enter it to finish the change.` }); }
      else { setCode(""); setCurrentCode(""); setNeedCurrent(false); toast({ title: "Email address changed", description: `You now sign in with ${next.personal.email}.` }); }
    } catch (err) { setError(errorMessage(err)); }
    setBusy(false);
  };
  return <SettingsCard id="email" title="Email address" description="Used to sign in and for account emails. A change only takes effect after you confirm the code we send.">
    <div className="flex flex-wrap items-center justify-between gap-3"><p className="break-all font-medium">{current || "No email on this account"}</p>{!open && !pending && <Button variant="outline" size="sm" onClick={() => { setEmail(""); setError(""); setOpen(true); }}><Pencil />Change email</Button>}</div>
    {open && !pending && <form className="mt-4 space-y-4" noValidate onSubmit={e => { e.preventDefault(); void send(email); }}>
      <div className="space-y-2"><Label htmlFor="new-email">New email address</Label><Input id="new-email" type="email" autoComplete="email" maxLength={255} required value={email} onChange={e => setEmail(e.target.value)} /></div>
      <FormError>{professionalWording(error)}</FormError>
      <FormActions busy={busy} dirty={email.trim() !== ""} saveLabel="Send verification code" onCancel={() => { setOpen(false); setEmail(""); setError(""); }} onReset={() => { setEmail(""); setError(""); }} />
    </form>}
    {pending && <div className="mt-4 space-y-4 rounded-md border border-primary/30 bg-primary/5 p-4">
      <p className="text-sm">Waiting for confirmation of <strong className="break-all">{pending}</strong>. Your current email keeps working until then.</p>
      <div className="space-y-2"><Label htmlFor="email-code">Code sent to your new email</Label><div className="flex flex-wrap gap-2">{codeField("email-code", code, setCode)}<Button disabled={busy} onClick={() => void confirm("new")}>{busy && <LoaderCircle className="animate-spin" />}Confirm</Button></div></div>
      {needCurrent && <div className="space-y-2"><Label htmlFor="email-code-current">Code sent to {current}</Label><div className="flex flex-wrap gap-2">{codeField("email-code-current", currentCode, setCurrentCode)}<Button disabled={busy} onClick={() => void confirm("current")}>Confirm</Button></div></div>}
      <FormError>{professionalWording(error)}</FormError>
      <div className="flex flex-wrap items-center gap-2"><Button variant="outline" size="sm" disabled={busy || cooldown.left > 0} onClick={() => void send(pending)}>{cooldown.left > 0 ? `Resend code in ${cooldown.left}s` : "Resend code"}</Button><p className="text-xs text-muted-foreground">Codes expire after a short time. You can also use the link in the email.</p></div>
    </div>}
  </SettingsCard>;
}

const phoneProblem = (message: string) => /provider|not enabled|disabled|unsupported|sms/i.test(message) ? "Text-message verification is not switched on for FrustFreeOps yet, so mobile numbers cannot be verified right now. Your saved number is unchanged."
  : /already|registered|exists/i.test(message) ? "That mobile number is already used by another account."
  : /rate|seconds|too many|wait/i.test(message) ? "Please wait a minute before asking for another code." : message || "The code could not be sent. Please try again.";

function PhoneCard({ data, run }: Props) {
  const { refreshProfile } = useAuth();
  const [open, setOpen] = useState(false);
  const [country, setCountry] = useState(data.personal.country && DIAL_CODES.some(d => d.country === data.personal.country) ? data.personal.country : "US");
  const [national, setNational] = useState("");
  const [sentTo, setSentTo] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const cooldown = useCooldown();
  const send = async () => {
    const number = mobileNumber(country, national);
    if (number.error) { setError(number.error); return; }
    if (number.e164 === data.personal.phone) { setError("That is already your verified mobile number."); return; }
    setBusy(true); setError("");
    const { error: failed } = await supabase.auth.updateUser({ phone: number.e164 });
    if (failed) setError(phoneProblem(failed.message));
    else { setSentTo(number.e164); setCode(""); cooldown.start(); toast({ title: "Code sent by text message", description: `Enter the 6-digit code sent to ${number.e164}.` }); }
    setBusy(false);
  };
  const confirm = async () => {
    if (!/^\d{6}$/.test(code)) { setError("Enter the 6-digit code from the text message."); return; }
    setBusy(true); setError("");
    const { error: failed } = await supabase.auth.verifyOtp({ phone: sentTo, token: code, type: "phone_change" });
    if (failed) { setError(/expired/i.test(failed.message) ? "That code has expired or is not correct. Send a new code and try again." : "That code is not correct. Check the message and try again."); setBusy(false); return; }
    try { await run("sync_contact"); await refreshProfile(); setOpen(false); setSentTo(""); setNational(""); setCode(""); toast({ title: "Mobile number verified", description: "Your new number is saved." }); }
    catch (err) { setError(errorMessage(err)); }
    setBusy(false);
  };
  const close = () => { setOpen(false); setSentTo(""); setNational(""); setCode(""); setError(""); };
  return <SettingsCard id="mobile" title="Mobile number" description="Saved only after you confirm a code sent by text message. It is never shown to other members.">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <p className="font-medium">{data.personal.phone ? <>{data.personal.phone} <Badge variant="outline" className="ml-2">Verified</Badge></> : "No verified mobile number"}</p>
      {!open && <Button variant="outline" size="sm" onClick={() => { setError(""); setOpen(true); }}><Pencil />{data.personal.phone ? "Change number" : "Add number"}</Button>}
    </div>
    {open && !sentTo && <form className="mt-4 space-y-4" noValidate onSubmit={e => { e.preventDefault(); void send(); }}>
      <div className="grid gap-4 sm:grid-cols-[minmax(0,14rem)_minmax(0,1fr)]">
        <div className="space-y-2"><Label htmlFor="dial-code">Country code</Label><Select value={country} onValueChange={setCountry}><SelectTrigger id="dial-code"><SelectValue /></SelectTrigger><SelectContent className="max-h-72">{DIAL_CODES.map(d => <SelectItem key={d.country} value={d.country}>{d.name} ({d.dial})</SelectItem>)}</SelectContent></Select></div>
        <div className="space-y-2"><Label htmlFor="mobile-number">Mobile number</Label><Input id="mobile-number" type="tel" inputMode="tel" autoComplete="tel-national" maxLength={20} required value={national} onChange={e => setNational(e.target.value)} /></div>
      </div>
      <FormError>{professionalWording(error)}</FormError>
      <FormActions busy={busy} dirty={national.trim() !== ""} saveLabel="Send code" onCancel={close} onReset={() => { setNational(""); setError(""); }} />
    </form>}
    {open && sentTo && <div className="mt-4 space-y-4">
      <div className="space-y-2"><Label htmlFor="mobile-code">Code sent to {sentTo}</Label><div className="flex flex-wrap gap-2">{codeField("mobile-code", code, setCode)}<Button disabled={busy} onClick={() => void confirm()}>{busy && <LoaderCircle className="animate-spin" />}Confirm number</Button></div></div>
      <FormError>{professionalWording(error)}</FormError>
      <div className="flex flex-wrap gap-2"><Button variant="outline" size="sm" disabled={busy || cooldown.left > 0} onClick={() => void send()}>{cooldown.left > 0 ? `Resend code in ${cooldown.left}s` : "Resend code"}</Button><Button variant="ghost" size="sm" disabled={busy} onClick={close}>Cancel</Button></div>
    </div>}
  </SettingsCard>;
}

const blankAddress = { id: "", kind: "residential", label: "", recipient: "", line1: "", line2: "", city: "", region: "", postal_code: "", country: "", is_primary: false };
type AddressForm = typeof blankAddress;
const toForm = (a: Address): AddressForm => ({ id: a.id, kind: a.kind, label: a.label ?? "", recipient: a.recipient ?? "", line1: a.line1, line2: a.line2 ?? "", city: a.city, region: a.region ?? "", postal_code: a.postal_code ?? "", country: a.country, is_primary: a.is_primary });

function AddressesCard({ data, run }: Props) {
  const [form, setForm] = useState<AddressForm | null>(null);
  const [start, setStart] = useState<AddressForm>(blankAddress);
  const [remove, setRemove] = useState<Address | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const open = (a?: Address) => { const initial = a ? toForm(a) : { ...blankAddress, country: data.personal.country ?? "" }; setStart(initial); setForm(initial); setError(""); };
  const set = <K extends keyof AddressForm>(key: K, value: AddressForm[K]) => setForm(f => f && ({ ...f, [key]: value }));
  const dirty = Boolean(form) && JSON.stringify(form) !== JSON.stringify(start);
  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (!form) return;
    const problem = addressError(form);
    if (problem) { setError(problem); return; }
    setBusy(true); setError("");
    try { await run("save_address", { ...form, id: form.id || null }); setForm(null); toast({ title: form.id ? "Address updated" : "Address added" }); }
    catch (err) { setError(errorMessage(err)); }
    setBusy(false);
  };
  const act = async (action: string, a: Address, done: string) => {
    setBusy(true);
    try { await run(action, { id: a.id }); toast({ title: done }); }
    catch (err) { toast({ title: "That did not work", description: errorMessage(err), variant: "destructive" }); }
    setBusy(false); setRemove(null);
  };
  return <SettingsCard id="addresses" title="Addresses" description="Private residential and business addresses. Only you and FrustFreeOps can see them; they are never part of your public profile." badge={<Button size="sm" variant="outline" onClick={() => open()}><Plus />Add address</Button>}>
    {data.addresses.length === 0 ? <p className="rounded-md border border-dashed border-border p-4 text-sm text-muted-foreground">No addresses saved yet.</p> : <ul className="space-y-3">{data.addresses.map(a => <li key={a.id} className="rounded-md border border-border p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0"><p className="flex flex-wrap items-center gap-2 text-sm font-semibold"><MapPin className="h-4 w-4 text-primary" aria-hidden="true" />{a.label || (a.kind === "business" ? "Business address" : "Residential address")}<Badge variant="outline" className="capitalize">{a.kind}</Badge>{a.is_primary && <Badge>Primary</Badge>}</p>{a.recipient && <p className="mt-1 text-sm">{a.recipient}</p>}<p className="mt-1 break-words text-sm text-muted-foreground">{formatAddress(a)}</p></div>
        <div className="flex flex-wrap gap-2">{!a.is_primary && <Button size="sm" variant="ghost" disabled={busy} onClick={() => void act("set_primary_address", a, "Primary address updated")}><Star />Make primary</Button>}<Button size="icon" variant="outline" aria-label={`Edit ${a.label || a.line1}`} title="Edit address" onClick={() => open(a)}><Pencil /></Button><Button size="icon" variant="outline" aria-label={`Delete ${a.label || a.line1}`} title="Delete address" onClick={() => setRemove(a)}><Trash2 /></Button></div>
      </div>
    </li>)}</ul>}
    <Dialog open={form !== null} onOpenChange={o => { if (!o && !busy) setForm(null); }}>
      <DialogContent className="workspace-theme max-h-[90dvh] overflow-y-auto border-border bg-card text-card-foreground sm:max-w-lg">
        <DialogHeader><DialogTitle>{form?.id ? "Edit address" : "Add address"}</DialogTitle><DialogDescription>Kept private to your account.</DialogDescription></DialogHeader>
        {form && <form onSubmit={save} className="space-y-4" noValidate>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2"><Label htmlFor="address-kind">Type</Label><Select value={form.kind} onValueChange={v => set("kind", v)}><SelectTrigger id="address-kind"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="residential">Residential</SelectItem><SelectItem value="business">Business</SelectItem></SelectContent></Select></div>
            <div className="space-y-2"><Label htmlFor="address-label">Label (optional)</Label><Input id="address-label" maxLength={60} placeholder="Home, Office…" value={form.label} onChange={e => set("label", e.target.value)} /></div>
          </div>
          <div className="space-y-2"><Label htmlFor="address-recipient">{form.kind === "business" ? "Business name (optional)" : "Full name (optional)"}</Label><Input id="address-recipient" maxLength={120} value={form.recipient} onChange={e => set("recipient", e.target.value)} /></div>
          <div className="space-y-2"><Label htmlFor="address-line1">Address line 1</Label><Input id="address-line1" autoComplete="address-line1" maxLength={200} required value={form.line1} onChange={e => set("line1", e.target.value)} /></div>
          <div className="space-y-2"><Label htmlFor="address-line2">Address line 2 (optional)</Label><Input id="address-line2" autoComplete="address-line2" maxLength={200} value={form.line2} onChange={e => set("line2", e.target.value)} /></div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2"><Label htmlFor="address-city">City</Label><Input id="address-city" autoComplete="address-level2" maxLength={100} required value={form.city} onChange={e => set("city", e.target.value)} /></div>
            <div className="space-y-2"><Label htmlFor="address-region">State / Region (optional)</Label><Input id="address-region" autoComplete="address-level1" maxLength={100} value={form.region} onChange={e => set("region", e.target.value)} /></div>
            <div className="space-y-2"><Label htmlFor="address-postal">Postal code (optional)</Label><Input id="address-postal" autoComplete="postal-code" maxLength={20} value={form.postal_code} onChange={e => set("postal_code", e.target.value)} /></div>
            <div className="space-y-2"><Label htmlFor="address-country">Country</Label><Select value={form.country} onValueChange={v => set("country", v)}><SelectTrigger id="address-country"><SelectValue placeholder="Choose a country" /></SelectTrigger><SelectContent className="max-h-72">{COUNTRIES.map(c => <SelectItem key={c.code} value={c.code}>{c.name}</SelectItem>)}</SelectContent></Select></div>
          </div>
          <label className="flex items-center gap-2 text-sm"><Checkbox checked={form.is_primary} disabled={start.is_primary} onCheckedChange={v => set("is_primary", Boolean(v))} />Use as my primary address</label>
          <FormError>{professionalWording(error)}</FormError>
          <DialogFooter className="gap-2 sm:justify-start"><FormActions busy={busy} dirty={dirty} onCancel={() => setForm(null)} onReset={() => { setForm(start); setError(""); }} /></DialogFooter>
        </form>}
      </DialogContent>
    </Dialog>
    <AlertDialog open={remove !== null} onOpenChange={o => { if (!o && !busy) setRemove(null); }}>
      <AlertDialogContent className="workspace-theme"><AlertDialogHeader><AlertDialogTitle>Delete this address?</AlertDialogTitle><AlertDialogDescription>{remove ? formatAddress(remove) : ""} will be removed from your account. This cannot be undone.</AlertDialogDescription></AlertDialogHeader>
        <AlertDialogFooter><AlertDialogCancel disabled={busy}>Keep address</AlertDialogCancel><AlertDialogAction disabled={busy} onClick={e => { e.preventDefault(); if (remove) void act("delete_address", remove, "Address deleted"); }}>Delete address</AlertDialogAction></AlertDialogFooter></AlertDialogContent>
    </AlertDialog>
  </SettingsCard>;
}

export function PersonalInfo({ data, run }: Props) {
  const { role, profile } = useAuth();
  const [params] = useSearchParams();
  const focus = params.get("focus");
  // A profile-completion shortcut lands on the field it names.
  useEffect(() => { if (!focus) return; const t = window.setTimeout(() => { const el = document.getElementById(focus); el?.scrollIntoView({ block: "center" }); el?.focus(); }, 150); return () => window.clearTimeout(t); }, [focus]);
  return <div className="space-y-5">
    <NameCard data={data} run={run} />
    <EmailCard data={data} run={run} />
    <PhoneCard data={data} run={run} />
    <AddressesCard data={data} run={run} />
    <SettingsCard id="picture" title="Profile picture" description={role === "worker" ? "Clients see this picture when they review your interest in a task." : "Shown on your account across the workspace."}><AvatarUpload /></SettingsCard>
    <SettingsCard id="location" title="Public location" description="Your country and state come from registration and are what other members may see. Your city and saved addresses stay private.">
      <dl className="divide-y divide-border"><Row label="Country">{countryLabel(data.personal.country) ?? "Not set"}</Row><Row label="State / Region">{data.personal.state || "Not set"}</Row></dl>
      <p className="mt-3 text-sm text-muted-foreground">Moved or need a correction? <Link to="/support" className="font-medium text-primary underline-offset-4 hover:underline">Contact Customer Support</Link> and our team will update it after checking.</p>
    </SettingsCard>
    {role === "worker" && profile && <div className="space-y-4"><WorkerCompletionTracker profile={profile} /><div className="rounded-lg border border-border bg-card px-5 sm:px-6 [&>section]:mt-0 [&>section]:border-0"><ProfessionalProfileForm key={profile.user_id} /></div></div>}
    {role === "client" && profile && <div className="rounded-lg border border-border bg-card px-5 sm:px-6 [&>section]:mt-0 [&>section]:border-0"><ClientProfileForm key={profile.user_id} /></div>}
  </div>;
}
