import { professionalWording } from "@/lib/member-wording";
import { useState } from "react";
import type { FormEvent } from "react";
import { Link } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CreditCard, LoaderCircle, ShieldCheck, Trash2, Wallet } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/auth-context";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { toast } from "@/hooks/use-toast";
import { AuthorizePaymentMethodButton } from "@/components/app/AuthorizePaymentMethod";
import { SubscriptionSettings } from "@/components/app/SubscriptionSettings";
import { money } from "@/lib/currency";
import { MIN_WITHDRAWAL } from "@/lib/wallet";
import { payoutStatusLabel, workerWhopApproved, WHOP_MODE } from "@/lib/payouts";
import { TAX_ID_TYPES, billingError, formatAddress, type AccountSettingsData } from "@/lib/account-settings";
import type { RunSettings } from "@/hooks/use-account-settings";
import { FormActions, FormError, Row, SettingsCard, errorMessage } from "./SettingsShared";

type Props = { data: AccountSettingsData; run: RunSettings };
type Card = { brand: string | null; last4: string; exp_month: number | null; exp_year: number | null };
const when = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" });
const IN_TRANSIT = ["pending", "processing", "reversal_pending", "manual_review"];

function PaymentMethodCard({ data, run }: Props) {
  const { user, refreshProfile } = useAuth();
  const queryClient = useQueryClient();
  const onFile = data.billing.payment_method_on_file;
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const card = useQuery({
    queryKey: ["payment-method", user?.id, onFile], enabled: Boolean(user) && onFile, retry: false,
    queryFn: async () => { const { data: body, error } = await supabase.functions.invoke<{ card: Card | null }>("payment-method", { body: { action: "get" } }); if (error) throw error; return body?.card ?? null; },
  });
  const remove = async () => {
    setBusy(true);
    try { const { data: body, error: failed } = await supabase.functions.invoke<{ removed?: boolean; error?: string }>("payment-method", { body: { action: "remove" } });
      let result = body;
      if (failed && "context" in failed && failed.context instanceof Response) result = await failed.context.json().catch(() => null);
      if (failed || !result?.removed) throw new Error(result?.error ?? "Whop could not remove the card. Please try again.");
      await run("get"); await refreshProfile(); await queryClient.invalidateQueries({ queryKey: ["payment-method"] }); toast({ title: "Payment method removed", description: "FrustFreeOps no longer has a saved card for your account." }); }
    catch (err) { toast({ title: "The card was not removed", description: errorMessage(err), variant: "destructive" }); }
    setBusy(false); setConfirm(false);
  };
  return <SettingsCard id="payment-methods" title="Payment methods" description="Cards are entered and stored by Whop, our payment provider. FrustFreeOps never sees or stores your card number or security code." badge={WHOP_MODE === "sandbox" ? <Badge variant="outline">Whop test mode</Badge> : undefined}>
    {!onFile ? <div className="space-y-3"><p className="rounded-md border border-dashed border-border p-4 text-sm text-muted-foreground">No payment method saved. Fixed-price projects are paid at checkout; a saved card is only needed for hourly and call-first projects.</p><AuthorizePaymentMethodButton /></div> : <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-border p-4">
        <div className="flex min-w-0 items-center gap-3"><CreditCard className="h-5 w-5 shrink-0 text-primary" aria-hidden="true" /><div className="min-w-0">
          {card.isLoading ? <p className="flex items-center gap-2 text-sm text-muted-foreground"><LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />Reading card details from Whop…</p>
            : card.data ? <><p className="text-sm font-semibold capitalize">{card.data.brand ?? "Card"} •••• {card.data.last4}</p>{card.data.exp_month && card.data.exp_year && <p className="text-xs text-muted-foreground">Expires {String(card.data.exp_month).padStart(2, "0")}/{String(card.data.exp_year).slice(-2)}</p>}</>
            : <><p className="text-sm font-semibold">Card saved with Whop</p><p className="text-xs text-muted-foreground">Whop did not return the masked card details just now, so they cannot be shown here.</p></>}
        </div></div>
        <Badge>Default</Badge>
      </div>
      <p className="text-sm text-muted-foreground">FrustFreeOps keeps one saved card, so it is always the default. Adding another replaces it.</p>
      <div className="flex flex-wrap gap-2"><AuthorizePaymentMethodButton size="sm" /><Button size="sm" variant="outline" disabled={busy} onClick={() => setConfirm(true)}><Trash2 />Remove card</Button></div>
    </div>}
    <AlertDialog open={confirm} onOpenChange={o => { if (!o && !busy) setConfirm(false); }}>
      <AlertDialogContent className="workspace-theme"><AlertDialogHeader><AlertDialogTitle>Remove your saved card?</AlertDialogTitle><AlertDialogDescription>Whop will remove this saved card and FrustFreeOps will stop using it. You will need to add one again before posting an hourly or call-first project. A card still needed for an hourly project or active subscription cannot be removed.</AlertDialogDescription></AlertDialogHeader>
        <AlertDialogFooter><AlertDialogCancel disabled={busy}>Keep card</AlertDialogCancel><AlertDialogAction disabled={busy} onClick={e => { e.preventDefault(); void remove(); }}>Remove card</AlertDialogAction></AlertDialogFooter></AlertDialogContent>
    </AlertDialog>
  </SettingsCard>;
}

function BillingDetailsCard({ data, run }: Props) {
  const b = data.billing;
  const saved = { billing_name: b.billing_name, company_name: b.company_name, tax_id_type: b.tax_id_type, tax_id: b.tax_id, billing_address_id: b.billing_address_id ?? "" };
  const [form, setForm] = useState(saved);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const dirty = JSON.stringify(form) !== JSON.stringify(saved);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const problem = billingError(form);
    if (problem) { setError(problem); return; }
    setBusy(true); setError("");
    try { await run("save_billing", { ...form, billing_address_id: form.billing_address_id || null }); toast({ title: "Billing details saved" }); }
    catch (err) { setError(errorMessage(err)); }
    setBusy(false);
  };
  return <SettingsCard id="billing-details" title="Billing information" description="Kept by FrustFreeOps for your records and for the team when you ask for an invoice. Whop's own receipts use the details you enter on Whop's checkout page; these fields are not sent to Whop.">
    <form onSubmit={submit} className="space-y-4" noValidate>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2"><Label htmlFor="billing-name">Billing name</Label><Input id="billing-name" maxLength={120} autoComplete="name" value={form.billing_name} onChange={e => setForm({ ...form, billing_name: e.target.value })} /></div>
        <div className="space-y-2"><Label htmlFor="billing-company">Business name (optional)</Label><Input id="billing-company" maxLength={120} autoComplete="organization" value={form.company_name} onChange={e => setForm({ ...form, company_name: e.target.value })} /></div>
        <div className="space-y-2"><Label htmlFor="tax-type">VAT / tax registration</Label><Select value={form.tax_id_type || "none"} onValueChange={v => setForm({ ...form, tax_id_type: v === "none" ? "" : v, tax_id: v === "none" ? "" : form.tax_id })}><SelectTrigger id="tax-type"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="none">Not registered</SelectItem>{TAX_ID_TYPES.map(t => <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>)}</SelectContent></Select></div>
        <div className="space-y-2"><Label htmlFor="tax-id">Registration number</Label><Input id="tax-id" maxLength={40} disabled={!form.tax_id_type} value={form.tax_id} onChange={e => setForm({ ...form, tax_id: e.target.value })} /></div>
      </div>
      <div className="space-y-2"><Label htmlFor="billing-address">Billing address</Label>
        {data.addresses.length === 0 ? <p className="text-sm text-muted-foreground">Add an address in <Link to="/settings?section=personal#addresses" className="font-medium text-primary underline-offset-4 hover:underline">Personal Information</Link> to use it for billing.</p>
          : <Select value={form.billing_address_id || "none"} onValueChange={v => setForm({ ...form, billing_address_id: v === "none" ? "" : v })}><SelectTrigger id="billing-address"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="none">No billing address</SelectItem>{data.addresses.map(a => <SelectItem key={a.id} value={a.id}>{a.label ? `${a.label} · ` : ""}{formatAddress(a)}</SelectItem>)}</SelectContent></Select>}
      </div>
      <FormError>{professionalWording(error)}</FormError>
      <FormActions busy={busy} dirty={dirty} onCancel={() => { setForm(saved); setError(""); }} onReset={() => { setForm(saved); setError(""); }} />
    </form>
  </SettingsCard>;
}

function PayoutCard() {
  const { user, profile } = useAuth();
  const verified = workerWhopApproved(profile);
  const history = useQuery({
    queryKey: ["settings-withdrawals", user?.id], enabled: Boolean(user),
    queryFn: async () => {
      const { data, error } = await supabase.from("payout_requests").select("id,amount,currency,status,requested_at,completed_at,failure_reason,whop_transfer_id,whop_payout_id").eq("worker_id", user!.id).order("requested_at", { ascending: false }).order("id").limit(20);
      if (error) throw error;
      return data;
    },
  });
  const pending = (history.data ?? []).filter(r => IN_TRANSIT.includes(r.status)).reduce((sum, r) => sum + Number(r.amount), 0);
  const status = !profile?.whop_account_id ? "Not started" : verified ? "Approved" : profile.whop_verification_status === "rejected" ? "Rejected by Whop" : "In progress";
  return <>
    <SettingsCard id="payout-account" title="Payout account" description="Your bank details and identity check are entered on Whop's secure pages. FrustFreeOps stores only the status Whop reports." badge={<Badge variant={verified ? "default" : "outline"}><ShieldCheck className="mr-1 h-4 w-4" aria-hidden="true" />{verified ? "Verified" : "Not verified"}</Badge>}>
      <dl className="divide-y divide-border"><Row label="Onboarding">{status}</Row><Row label="Whop verification">{profile?.whop_verification_status ? profile.whop_verification_status.replace(/_/g, " ") : "not started"}</Row><Row label="Environment">{WHOP_MODE === "sandbox" ? "Whop test mode" : "Live"}</Row></dl>
      <Button asChild className="mt-4" variant="outline"><Link to="/payout-setup">{verified ? "Manage payout account" : "Complete payout verification"}</Link></Button>
    </SettingsCard>
    <SettingsCard id="balances" title="Balances and withdrawals" description="Read straight from your wallet records. Withdrawals are requested in Wallet.">
      <dl className="grid gap-3 sm:grid-cols-2">
        <div className="rounded-md border border-border p-4"><dt className="text-xs text-muted-foreground">Available balance</dt><dd className="mt-1 text-2xl font-semibold tabular-nums">{money(Number(profile?.wallet_balance ?? 0))}</dd></div>
        <div className="rounded-md border border-border p-4"><dt className="text-xs text-muted-foreground">Pending withdrawals</dt><dd className="mt-1 text-2xl font-semibold tabular-nums">{history.isLoading ? "…" : money(pending)}</dd></div>
      </dl>
      <Button asChild className="mt-4"><Link to="/wallet"><Wallet />{verified ? "Withdraw in Wallet" : "Open Wallet"}</Link></Button>
      {!verified && <p className="mt-2 text-sm text-muted-foreground">Withdrawals open once Whop approves your payout verification. The minimum is {money(MIN_WITHDRAWAL)}, though many banks accept only $10.00 or more.</p>}
      <h4 className="mt-6 text-sm font-semibold">Withdrawal history</h4>
      {history.isError ? <p role="alert" className="mt-2 text-sm text-destructive">Your withdrawals could not be loaded. Please refresh.</p>
        : history.isLoading ? <LoaderCircle className="mt-3 animate-spin text-primary" aria-label="Loading withdrawals" />
        : !history.data?.length ? <p className="mt-2 rounded-md border border-dashed border-border p-4 text-sm text-muted-foreground">No withdrawals yet.</p>
        : <ul className="mt-2 divide-y divide-border">{history.data.map(r => <li key={r.id} className="flex flex-wrap items-start justify-between gap-3 py-3 text-sm">
          <div className="min-w-0"><p className="font-semibold tabular-nums">{money(Number(r.amount))}</p><p className="text-xs text-muted-foreground">Requested {when.format(new Date(r.requested_at))}{r.completed_at ? ` · Completed ${when.format(new Date(r.completed_at))}` : ""}</p><p className="break-all text-xs text-muted-foreground">Reference {r.whop_payout_id ?? r.whop_transfer_id ?? r.id}</p>{r.failure_reason && <p className="mt-1 text-xs text-destructive">{r.failure_reason} <Link to="/wallet" className="font-medium underline">Open Wallet</Link> to try again, or contact support.</p>}</div>
          <Badge variant={r.status === "completed" ? "default" : "outline"}>{payoutStatusLabel(r.status)}</Badge>
        </li>)}</ul>}
    </SettingsCard>
  </>;
}

export function BillingSettings({ data, run }: Props) {
  const { role } = useAuth();
  const wrapped = "rounded-lg border border-border bg-card px-5 sm:px-6 [&>section]:mt-0 [&>section]:border-0";
  if (role === "worker") return <div className="space-y-5"><PayoutCard /><div className={wrapped}><SubscriptionSettings /></div></div>;
  return <div className="space-y-5">
    <PaymentMethodCard data={data} run={run} />
    <div className={wrapped}><SubscriptionSettings /></div>
    <BillingDetailsCard data={data} run={run} />
    <SettingsCard id="receipts" title="Receipts and payment history" description="Every confirmed payment and refund on your projects, with its Whop reference.">
      <div className="flex flex-wrap gap-2"><Button asChild variant="outline"><Link to="/client-tools?tool=activity">Open Activity Centre</Link></Button>{data.billing.plan === "pro" && <Button asChild variant="outline"><Link to="/client-tools?tool=spending">Open Spending Insights</Link></Button>}</div>
      <p className="mt-3 text-sm text-muted-foreground">Whop emails its own receipt for each payment to the address you used at checkout.</p>
    </SettingsCard>
  </div>;
}
