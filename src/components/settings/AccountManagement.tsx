import { useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeftRight, Download, LoaderCircle, PauseCircle, Trash2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/auth-context";
import { memberRoleLabel, professionalWording } from "@/lib/member-wording";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { toast } from "@/hooks/use-toast";
import { FoundingMembership } from "@/components/founding/FoundingMembership";
import { TrackRecord } from "@/components/app/TrackRecord";
import { useRoleSwitch } from "@/components/app/use-role-switch";
import { callSettings, downloadJson, type AccountSettingsData, type Obligation } from "@/lib/account-settings";
import type { RunSettings } from "@/hooks/use-account-settings";
import { FormError, SettingsCard, errorMessage } from "./SettingsShared";

type Props = { data: AccountSettingsData; run: RunSettings };
const day = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" });

const ObligationList = ({ items }: { items: Obligation[] }) => <ul className="space-y-2">{items.map(o => <li key={o.code} className="rounded-md border border-destructive/40 bg-destructive/5 p-3 text-sm"><p className="font-medium">{professionalWording(o.message)}</p><p className="mt-1 text-muted-foreground">{professionalWording(o.action)} <Link to={o.link} className="font-medium text-primary underline-offset-4 hover:underline">Open</Link></p></li>)}</ul>;

function RoleCard({ data }: { data: AccountSettingsData }) {
  const { role, label, busy, run } = useRoleSwitch();
  const { profile } = useAuth();
  if (!role) return null;
  const pro = data.billing.plan === "pro";
  return <SettingsCard id="switch-role" title="Switch between Client and Professional" description="One account can post projects as a Client and take projects as a Professional. Your projects, messages, connections, ratings, balances and history stay with the account whichever side you are using." badge={<Badge variant="outline" className="capitalize">Using: {memberRoleLabel(role, "none")}</Badge>}>
    <ul className="list-disc space-y-1 pl-5 text-sm text-muted-foreground">
      <li>Switching changes your dashboard and menu at once and is remembered on every device.</li>
      <li>Client Pro belongs to the Client side{pro ? ": your Pro tools are waiting when you switch back, and your subscription is unchanged." : "."}</li>
      <li>Switching never gives team or admin access.</li>
    </ul>
    <div className="mt-4 space-y-1">
      <p className="capitalize">Main Role: {memberRoleLabel(profile?.main_role, "Needs review")} 🔒</p>
      <p className="capitalize">Current View: {memberRoleLabel(role)}</p>
      <p className="text-sm text-muted-foreground">Your main role is the role you originally selected when creating your account. You can switch between Client and Professional views without changing your main role.</p>
    </div>
    <Button className="mt-4" disabled={busy} onClick={() => void run()}>{busy ? <LoaderCircle className="animate-spin" aria-hidden="true" /> : <ArrowLeftRight aria-hidden="true" />}{label}</Button>
  </SettingsCard>;
}

function DeactivateCard({ data, run }: Props) {
  const { refreshProfile } = useAuth();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const blocking = data.account.obligations.filter(o => o.blocks_deactivation);


  const pro = data.billing.plan === "pro";
  const confirm = async () => {
    setBusy(true); setError("");
    try {
      await run("deactivate");
      // Other devices are signed out; this one stays signed in so the reactivation screen can show.
      await supabase.auth.signOut({ scope: "others" });
      await refreshProfile();
      toast({ title: "Account deactivated", description: "Sign in and choose Reactivate whenever you want to come back." });
    } catch (err) { setError(errorMessage(err)); }
    setBusy(false);
  };
  return <SettingsCard id="deactivate" title="Deactivate account temporarily" description="Take a break without losing anything. You can come back at any time by signing in and choosing Reactivate.">
    {blocking.length > 0 && <div className="mb-4 space-y-2"><p className="text-sm font-medium">Finish these first:</p><ObligationList items={blocking} /></div>}
    <Button variant="outline" disabled={blocking.length > 0} onClick={() => { setError(""); setOpen(true); }}><PauseCircle />Deactivate my account</Button>
    <AlertDialog open={open} onOpenChange={o => { if (!o && !busy) setOpen(false); }}>
      <AlertDialogContent className="workspace-theme"><AlertDialogHeader><AlertDialogTitle>Deactivate your account?</AlertDialogTitle><AlertDialogDescription asChild><div className="space-y-3 text-sm text-muted-foreground">
        <ul className="list-disc space-y-1 pl-5">
          <li>Your profile is hidden from lists and from members you are not already working with.</li>
          <li>You cannot post, apply, message or withdraw until you reactivate.</li>
          <li>Every other device is signed out, and active recurring schedules are paused.</li>
          <li>Nothing is deleted: projects, messages, ratings, balances and history are kept.</li>
          <li>{pro ? "Your Client Pro subscription keeps renewing and being charged while you are away. Cancel it in Payment & Billing first if you do not want that." : "You have no paid subscription, so nothing is charged while you are away."}</li>
        </ul>
        <FormError>{professionalWording(error)}</FormError>
      </div></AlertDialogDescription></AlertDialogHeader>
        <AlertDialogFooter><AlertDialogCancel disabled={busy}>Stay active</AlertDialogCancel><AlertDialogAction disabled={busy} onClick={e => { e.preventDefault(); void confirm(); }}>{busy && <LoaderCircle className="animate-spin" aria-hidden="true" />}Deactivate</AlertDialogAction></AlertDialogFooter></AlertDialogContent>
    </AlertDialog>
  </SettingsCard>;
}

async function sendCode(): Promise<string> {
  const { data, error } = await supabase.functions.invoke<{ sent?: boolean; error?: string }>("account-otp", { body: { purpose: "delete_account" } });
  let body = data;
  if (error && "context" in error && error.context instanceof Response) body = await error.context.json().catch(() => null);
  if (error || !body?.sent) throw new Error(typeof body?.error === "string" ? body.error : "The code could not be sent. Please try again.");
  return "sent";
}

function DeleteCard({ data, run }: Props) {
  const request = data.account.deletion_request;
  const open = request && (request.status === "pending" || request.status === "approved");
  const obligations = data.account.obligations;
  const [step, setStep] = useState<"idle" | "code" | "confirm">("idle");
  const [code, setCode] = useState("");
  const [reason, setReason] = useState("");
  const [agree, setAgree] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [cancelOpen, setCancelOpen] = useState(false);
  const guard = async (work: () => Promise<void>) => { setBusy(true); setError(""); try { await work(); } catch (err) { setError(errorMessage(err)); } setBusy(false); };
  const send = () => guard(async () => { await sendCode(); setCode(""); setStep("code"); toast({ title: "Verification code sent", description: `Check ${data.personal.email} for a 6-digit code. It expires in 10 minutes.` }); });
  const verify = () => guard(async () => {
    if (!/^\d{6}$/.test(code)) throw new Error("Enter the 6-digit code from the email.");
    const result = await callSettings<{ verified: boolean; message?: string }>("verify_code", { purpose: "delete_account", code });
    if (!result.verified) throw new Error(result.message ?? "That code is not correct.");
    setStep("confirm");
  });
  const submit = () => guard(async () => { await run("request_deletion", { reason }); setStep("idle"); setReason(""); setAgree(false); toast({ title: "Deletion request received", description: "Our team will review it and email you the outcome." }); });
  const cancel = () => guard(async () => { await run("cancel_deletion"); setCancelOpen(false); toast({ title: "Deletion request cancelled" }); });
  return <SettingsCard id="delete" title="Delete account permanently" description="Ask us to close your account for good. We confirm it is you with a code sent to your email, check nothing is still owed, and then our team reviews the request. Records we must keep by law, such as payments and disputes, are retained.">
    {open ? <div className="space-y-3">
      <div className="rounded-md border border-primary/30 bg-primary/5 p-4 text-sm"><p className="font-medium">{request.status === "approved" ? "Your deletion request was approved." : "Your deletion request is with our team."}</p><p className="mt-1 text-muted-foreground">Requested {day.format(new Date(request.requested_at))}. {request.status === "approved" ? "Your account is now hidden and will be closed by the team. Contact Customer Support if this is a mistake." : "You can keep using your account until it is decided."}</p></div>
      {request.status === "pending" && <Button variant="outline" disabled={busy} onClick={() => { setError(""); setCancelOpen(true); }}>Cancel my request</Button>}
      <FormError>{professionalWording(error)}</FormError>
    </div> : <div className="space-y-4">
      {request?.status === "rejected" && <p className="rounded-md border border-border p-3 text-sm">Your last request was not approved{request.review_note ? `: ${request.review_note}` : "."}</p>}
      {obligations.length > 0 ? <div className="space-y-2"><p className="text-sm font-medium">Deletion is blocked until these are settled:</p><ObligationList items={obligations} /></div>
        : step === "idle" ? <Button variant="destructive" disabled={busy} onClick={() => void send()}>{busy ? <LoaderCircle className="animate-spin" aria-hidden="true" /> : <Trash2 aria-hidden="true" />}Email me a verification code</Button>
        : step === "code" ? <div className="space-y-3">
          <div className="space-y-2"><Label htmlFor="delete-code">Code sent to {data.personal.email}</Label><div className="flex flex-wrap gap-2"><Input id="delete-code" className="w-40 tracking-widest" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={e => setCode(e.target.value.replace(/\D/g, ""))} /><Button disabled={busy} onClick={() => void verify()}>{busy && <LoaderCircle className="animate-spin" aria-hidden="true" />}Confirm code</Button></div></div>
          <div className="flex flex-wrap gap-2"><Button variant="outline" size="sm" disabled={busy} onClick={() => void send()}>Send a new code</Button><Button variant="ghost" size="sm" disabled={busy} onClick={() => { setStep("idle"); setCode(""); setError(""); }}>Cancel</Button></div>
        </div>
        : <div className="space-y-3">
          <div className="space-y-2"><Label htmlFor="delete-reason">Why are you leaving? (optional)</Label><Textarea id="delete-reason" rows={3} maxLength={1000} value={reason} onChange={e => setReason(e.target.value)} /></div>
          <label className="flex items-start gap-2 text-sm"><Checkbox className="mt-0.5" checked={agree} onCheckedChange={v => setAgree(Boolean(v))} />I understand that once approved my account is closed permanently and cannot be restored.</label>
          <div className="flex flex-wrap gap-2"><Button variant="destructive" disabled={busy || !agree} onClick={() => void submit()}>{busy && <LoaderCircle className="animate-spin" aria-hidden="true" />}Submit deletion request</Button><Button variant="outline" disabled={busy} onClick={() => { setStep("idle"); setReason(""); setAgree(false); setError(""); }}>Cancel</Button></div>
        </div>}
      <FormError>{professionalWording(error)}</FormError>
    </div>}
    <AlertDialog open={cancelOpen} onOpenChange={o => { if (!o && !busy) setCancelOpen(false); }}>
      <AlertDialogContent className="workspace-theme"><AlertDialogHeader><AlertDialogTitle>Cancel your deletion request?</AlertDialogTitle><AlertDialogDescription>Your account stays open and nothing changes.</AlertDialogDescription></AlertDialogHeader>
        <AlertDialogFooter><AlertDialogCancel disabled={busy}>Keep request</AlertDialogCancel><AlertDialogAction disabled={busy} onClick={e => { e.preventDefault(); void cancel(); }}>Cancel request</AlertDialogAction></AlertDialogFooter></AlertDialogContent>
    </AlertDialog>
  </SettingsCard>;
}

function ExportCard() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const download = async () => {
    setBusy(true); setError("");
    try {
      const data = await callSettings<Record<string, unknown>>("export");
      downloadJson(`frustfreeops-my-data-${new Date().toISOString().slice(0, 10)}.json`, data);
      toast({ title: "Your data file is ready", description: "It was saved to this device's downloads." });
    } catch (err) { setError(errorMessage(err, "Your data could not be prepared. Please try again.")); }
    setBusy(false);
  };
  return <SettingsCard id="export" title="Download my data" description="A file with your account details, profile, preferences, addresses, projects, applications, quotations, earnings, withdrawals, refunds, ratings, support tickets and sign-in history. It is built for your signed-in account only and saved straight to this device; no copy is stored. Passwords, sign-in tokens, card and bank details and other members' private information are never included.">
    <Button variant="outline" disabled={busy} onClick={() => void download()}>{busy ? <LoaderCircle className="animate-spin" aria-hidden="true" /> : <Download aria-hidden="true" />}{busy ? "Preparing…" : "Download my data (JSON)"}</Button>
    <FormError>{professionalWording(error)}</FormError>
  </SettingsCard>;
}

export function AccountManagement({ data, run }: Props) {
  const wrapped = "rounded-lg border border-border bg-card px-5 sm:px-6 [&>section]:mt-0 [&>section]:border-0";
  return <div className="space-y-5">
    <RoleCard data={data} />
    <div className={wrapped}><FoundingMembership /></div>
    <div className={wrapped}><TrackRecord /></div>
    <ExportCard />
    <DeactivateCard data={data} run={run} />
    <DeleteCard data={data} run={run} />
  </div>;
}
