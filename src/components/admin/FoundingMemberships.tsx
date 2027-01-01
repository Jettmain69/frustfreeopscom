import { teamCan } from "@/lib/team-access";
import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { toast } from "@/hooks/use-toast";
import { useAuth } from "@/contexts/auth-context";
import { STATUS_LABEL, type MembershipStatus } from "@/lib/founding";

type Row = { user_id: string; code: string; name: string | null; email: string | null; role: "client" | "worker"; country: string | null; registered_at: string | null; qualified_at: string; awarded_at: string;
  status: MembershipStatus; reason: string | null; account_hold: boolean; account_deleted: boolean; welcome_requests: number; profile_missing: string[] };
type Page = { total: number; page: number; memberships: Row[] };
type Entry = { action: string; from: string | null; to: string | null; reason: string | null; at: string; by: string };
type Kind = "suspend" | "reinstate" | "revoke";
const ACTIONS: Record<Kind, { title: string; text: string; button: string }> = {
  suspend: { title: "Suspend this membership", text: "The badge, card actions and early access pause. The number is kept and returns on reinstatement.", button: "Suspend" },
  reinstate: { title: "Reinstate this membership", text: "The member gets the same number back. The account must still be in good standing with a complete profile.", button: "Reinstate" },
  revoke: { title: "Revoke this membership", text: "For a fraudulent or incorrect award. The membership ends and its number is never given to anyone else.", button: "Revoke" },
};
const HISTORY: Record<string, string> = { awarded: "Membership awarded", suspended: "Suspended", reinstated: "Reinstated", revoked: "Revoked", award_failed: "Award attempt failed", welcome_email_resent: "Welcome email sent again" };
const date = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString("en-GB") : "—");
const country = (code: string | null) => { try { return code ? new Intl.DisplayNames(["en"], { type: "region" }).of(code) ?? code : "—"; } catch { return code ?? "—"; } };

/** The membership register. Numbers are read-only here by design; status changes need a reason and are recorded. */
export function FoundingMemberships() {
  const { teamRole } = useAuth();
  const queryClient = useQueryClient();
  const allowed = teamCan(teamRole, "founding");
  const [role, setRole] = useState("all"), [status, setStatus] = useState("all"), [from, setFrom] = useState(""), [to, setTo] = useState(""), [page, setPage] = useState(0);
  const [search, setSearch] = useState(""), [term, setTerm] = useState("");
  useEffect(() => { const id = window.setTimeout(() => { setTerm(search.trim()); setPage(0); }, 300); return () => window.clearTimeout(id); }, [search]);
  const { data, error, isLoading, refetch } = useQuery({
    queryKey: ["admin-founding-memberships", role, status, term, from, to, page], enabled: allowed, placeholderData: previous => previous,
    queryFn: async () => {
      const { data: result, error: failed } = await supabase.rpc("admin_founding_memberships", { _role: role === "all" ? undefined : role, _status: status === "all" ? undefined : status, _search: term || undefined, _from: from || undefined, _to: to || undefined, _page: page });
      if (failed) throw failed;
      return result as unknown as Page;
    },
  });
  const [action, setAction] = useState<{ row: Row; kind: Kind } | null>(null);
  const [reason, setReason] = useState(""), [problem, setProblem] = useState(""), [busy, setBusy] = useState(false);
  const [history, setHistory] = useState<{ row: Row; entries: Entry[] | null } | null>(null);
  if (!allowed) return <p className="pt-5 text-sm text-muted-foreground">Your team role cannot manage founding memberships.</p>;

  const refresh = async () => { await refetch(); for (const key of ["admin-founding", "community-stats", "founding-member"]) void queryClient.invalidateQueries({ queryKey: [key] }); };
  const confirm = async () => {
    if (!action) return;
    if (!reason.trim()) { setProblem("Enter a reason. It is kept in the membership history."); return; }
    setBusy(true); setProblem("");
    const { error: failed } = await supabase.rpc("admin_set_founding_membership", { _user: action.row.user_id, _action: action.kind, _reason: reason.trim() });
    setBusy(false);
    if (failed) { setProblem(failed.message); return; }
    toast({ title: "Membership updated", description: `${action.row.code}: the change and its reason are recorded.` });
    setAction(null); setReason(""); await refresh();
  };
  const resend = async (row: Row) => {
    const { error: failed } = await supabase.rpc("admin_resend_founding_welcome", { _user: row.user_id });
    if (failed) toast({ variant: "destructive", title: "Welcome email not sent", description: failed.message });
    else { toast({ title: "Welcome email requested", description: `Sent again to the holder of ${row.code}.` }); await refetch(); }
  };
  const openHistory = async (row: Row) => {
    setHistory({ row, entries: null });
    const { data: entries, error: failed } = await supabase.rpc("admin_founding_audit", { _user: row.user_id });
    if (failed) { toast({ variant: "destructive", title: "History could not be loaded" }); setHistory(null); } else setHistory({ row, entries: entries as unknown as Entry[] });
  };
  const pages = Math.max(1, Math.ceil((data?.total ?? 0) / 50));

  return (
    <div className="space-y-5 pt-5">
      <div><h2 className="text-xl font-semibold">Memberships</h2><p className="mt-1 text-sm text-muted-foreground">Every membership ever awarded. Numbers are permanent and cannot be edited.</p></div>
      <div className="flex flex-wrap items-end gap-4">
        <div className="space-y-2"><Label htmlFor="fm-search">Search</Label><Input id="fm-search" type="search" placeholder="Name, email or number" className="w-56" value={search} onChange={e => setSearch(e.target.value)} /></div>
        <div className="min-w-36 space-y-2"><Label htmlFor="fm-role">Role</Label><Select value={role} onValueChange={v => { setRole(v); setPage(0); }}><SelectTrigger id="fm-role"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">All roles</SelectItem><SelectItem value="client">Client</SelectItem><SelectItem value="worker">Professional</SelectItem></SelectContent></Select></div>
        <div className="min-w-36 space-y-2"><Label htmlFor="fm-status">Status</Label><Select value={status} onValueChange={v => { setStatus(v); setPage(0); }}><SelectTrigger id="fm-status"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">All statuses</SelectItem><SelectItem value="active">Active</SelectItem><SelectItem value="suspended">Suspended</SelectItem><SelectItem value="revoked">Revoked</SelectItem></SelectContent></Select></div>
        <div className="space-y-2"><Label htmlFor="fm-from">Awarded from</Label><Input id="fm-from" type="date" value={from} onChange={e => { setFrom(e.target.value); setPage(0); }} /></div>
        <div className="space-y-2"><Label htmlFor="fm-to">Awarded through</Label><Input id="fm-to" type="date" value={to} onChange={e => { setTo(e.target.value); setPage(0); }} /></div>
      </div>
      {error ? <p role="alert" className="text-sm text-destructive">Memberships could not be loaded.</p> : isLoading || !data ? <p className="text-sm text-muted-foreground">Loading…</p> : <>
        <p className="text-sm text-muted-foreground">{data.total} {data.total === 1 ? "membership" : "memberships"}</p>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[64rem] text-left text-sm">
            <thead><tr className="border-b border-border text-muted-foreground">{["Membership ID", "Display name", "Role", "Country", "Registered", "Qualified", "Awarded", "Status", "Profile", "Actions"].map(h => <th key={h} scope="col" className="py-2 pr-3 font-medium last:text-right">{h}</th>)}</tr></thead>
            <tbody>
              {!data.memberships.length && <tr><td colSpan={10} className="py-5 text-muted-foreground">No memberships match. None have been awarded until a genuine member qualifies.</td></tr>}
              {data.memberships.map(m => <tr key={m.code} className="border-b border-border/60 align-top">
                <td className="py-3 pr-3 font-semibold tabular-nums">{m.code}</td>
                <td className="py-3 pr-3"><p className="break-words font-medium">{m.account_deleted ? "Deleted account" : m.name || "No name"}</p><p className="break-all text-xs text-muted-foreground">{m.email}</p></td>
                <td className="py-3 pr-3">{m.role === "worker" ? "Professional" : "Client"}</td>
                <td className="py-3 pr-3">{country(m.country)}</td>
                <td className="py-3 pr-3">{date(m.registered_at)}</td><td className="py-3 pr-3">{date(m.qualified_at)}</td><td className="py-3 pr-3">{date(m.awarded_at)}</td>
                <td className="py-3 pr-3"><p>{STATUS_LABEL[m.status]}{m.account_hold ? " (account)" : ""}</p>{m.reason && <p className="text-xs text-muted-foreground">{m.reason}</p>}</td>
                <td className="py-3 pr-3">{m.account_deleted ? "—" : m.profile_missing.length ? `Missing: ${m.profile_missing.join(", ")}` : "Complete"}</td>
                <td className="py-3"><div className="flex flex-wrap justify-end gap-2">
                  <Button size="sm" variant="outline" onClick={() => void openHistory(m)}>History</Button>
                  {m.status === "active" && <><Button size="sm" variant="outline" onClick={() => void resend(m)}>Resend email</Button><Button size="sm" variant="outline" onClick={() => { setProblem(""); setReason(""); setAction({ row: m, kind: "suspend" }); }}>Suspend</Button></>}
                  {m.status !== "active" && !m.account_deleted && <Button size="sm" variant="outline" onClick={() => { setProblem(""); setReason(""); setAction({ row: m, kind: "reinstate" }); }}>Reinstate</Button>}
                  {m.status !== "revoked" && <Button size="sm" variant="outline" onClick={() => { setProblem(""); setReason(""); setAction({ row: m, kind: "revoke" }); }}>Revoke</Button>}
                </div></td>
              </tr>)}
            </tbody>
          </table>
        </div>
        {data.total > 50 && <div className="flex items-center justify-between gap-3"><Button variant="outline" disabled={page === 0} onClick={() => setPage(p => p - 1)}>Previous</Button><span className="text-sm text-muted-foreground">Page {page + 1} of {pages}</span><Button variant="outline" disabled={page + 1 >= pages} onClick={() => setPage(p => p + 1)}>Next</Button></div>}
      </>}
      <Dialog open={Boolean(action)} onOpenChange={next => { if (!next && !busy) setAction(null); }}>
        {action && <DialogContent>
          <DialogHeader><DialogTitle>{ACTIONS[action.kind].title}</DialogTitle><DialogDescription>{action.row.code} · {action.row.name || action.row.email}. {ACTIONS[action.kind].text}</DialogDescription></DialogHeader>
          <div><Label htmlFor="fm-reason">Reason</Label><Textarea id="fm-reason" className="mt-1" maxLength={500} value={reason} onChange={e => setReason(e.target.value)} />{problem && <p role="alert" className="mt-2 text-sm text-destructive">{problem}</p>}</div>
          <DialogFooter><Button variant="outline" disabled={busy} onClick={() => setAction(null)}>Cancel</Button><Button disabled={busy} onClick={() => void confirm()}>{ACTIONS[action.kind].button}</Button></DialogFooter>
        </DialogContent>}
      </Dialog>
      <Dialog open={Boolean(history)} onOpenChange={next => { if (!next) setHistory(null); }}>
        {history && <DialogContent>
          <DialogHeader><DialogTitle>History of {history.row.code}</DialogTitle><DialogDescription>Every change to this membership, newest first. Entries cannot be edited or deleted.</DialogDescription></DialogHeader>
          {!history.entries ? <p className="text-sm text-muted-foreground">Loading…</p> : <ol className="max-h-80 space-y-3 overflow-y-auto">{history.entries.map((e, i) => <li key={i} className="text-sm"><p className="font-medium">{HISTORY[e.action] ?? e.action}</p><p className="text-muted-foreground">{new Date(e.at).toLocaleString("en-GB")} · {e.by}{e.reason ? ` · ${e.reason}` : ""}</p></li>)}</ol>}
        </DialogContent>}
      </Dialog>
    </div>
  );
}

type Preview = { campaign_active: boolean; eligible: { user_id: string; name: string | null; email: string | null; role: "client" | "worker"; qualified_at: string; registered_at: string; place: boolean; proposed_code: string | null }[];
  excluded: { name: string | null; email: string | null; why: string }[]; existing: number; client_remaining: number; worker_remaining: number };

/** Who would be numbered next, and who is left out and why. Looking changes nothing; awarding is a separate confirmed step. */
export function FoundingBackfill() {
  const { teamRole } = useAuth();
  const queryClient = useQueryClient();
  const allowed = teamCan(teamRole, "founding");
  const [confirming, setConfirming] = useState(false), [busy, setBusy] = useState(false);
  const { data, error, isLoading, refetch } = useQuery({
    queryKey: ["admin-founding-backfill"], enabled: allowed,
    queryFn: async () => { const { data: result, error: failed } = await supabase.rpc("admin_founding_backfill_preview"); if (failed) throw failed; return result as unknown as Preview; },
  });
  if (!allowed) return <p className="pt-5 text-sm text-muted-foreground">Your team role cannot manage founding memberships.</p>;
  if (error) return <p role="alert" className="pt-5 text-sm text-destructive">The preview could not be loaded.</p>;
  if (isLoading || !data) return <p className="pt-5 text-sm text-muted-foreground">Loading…</p>;
  const run = async () => {
    setBusy(true);
    const { data: awarded, error: failed } = await supabase.rpc("admin_run_founding_backfill");
    setBusy(false); setConfirming(false);
    if (failed) toast({ variant: "destructive", title: "Nothing was awarded", description: failed.message });
    else { toast({ title: `${awarded ?? 0} ${awarded === 1 ? "membership" : "memberships"} awarded`, description: "Recorded in the Activity Log and each membership's history." }); await refetch(); for (const key of ["admin-founding", "admin-founding-memberships", "community-stats"]) void queryClient.invalidateQueries({ queryKey: [key] }); }
  };
  const group = (r: "client" | "worker") => data.eligible.filter(e => e.role === r);
  return (
    <div className="space-y-6 pt-5">
      <div><h2 className="text-xl font-semibold">Existing member backfill</h2><p className="mt-1 text-sm text-muted-foreground">Accounts that qualify but hold no membership yet, in the order they qualified (email confirmation, Terms and registration dates, then account ID as the tie-breaker). {data.existing} existing {data.existing === 1 ? "membership is" : "memberships are"} never renumbered. Remaining: {data.client_remaining} client, {data.worker_remaining} professional.</p></div>
      {(["client", "worker"] as const).map(r => <section key={r}>
        <h3 className="text-lg font-semibold">Eligible existing {r === "client" ? "clients" : "professionals"} ({group(r).length})</h3>
        {!group(r).length ? <p className="mt-2 text-sm text-muted-foreground">Nobody is waiting.</p> : <ul className="mt-2 divide-y divide-border border-y border-border text-sm">{group(r).map(e => <li key={e.user_id} className="flex flex-wrap justify-between gap-3 py-2"><span className="min-w-0 break-words">{e.name || "No name"} <span className="text-muted-foreground">· {e.email} · qualified {date(e.qualified_at)}</span></span><span className="font-semibold tabular-nums">{e.place ? e.proposed_code : "No place left"}</span></li>)}</ul>}
      </section>)}
      <div className="flex flex-wrap items-center gap-3"><Button disabled={busy || !data.eligible.some(e => e.place) || !data.campaign_active} onClick={() => setConfirming(true)}>Award these memberships</Button>{!data.campaign_active && <p className="text-sm text-muted-foreground">The campaign is paused or complete. Resume it in Overview to award memberships.</p>}</div>
      <section><h3 className="text-lg font-semibold">Excluded accounts ({data.excluded.length})</h3>
        {!data.excluded.length ? <p className="mt-2 text-sm text-muted-foreground">None.</p> : <ul className="mt-2 divide-y divide-border border-y border-border text-sm">{data.excluded.map((e, i) => <li key={i} className="flex flex-wrap justify-between gap-3 py-2"><span className="min-w-0 break-words">{e.name || "No name"} <span className="text-muted-foreground">· {e.email}</span></span><span className="text-muted-foreground">{e.why}</span></li>)}</ul>}
      </section>
      <Dialog open={confirming} onOpenChange={next => { if (!busy) setConfirming(next); }}>
        <DialogContent><DialogHeader><DialogTitle>Award permanent numbers</DialogTitle><DialogDescription>{data.eligible.filter(e => e.place).length} {data.eligible.filter(e => e.place).length === 1 ? "account receives its number" : "accounts receive their numbers"} as shown. Numbers can never be changed or reused afterwards.</DialogDescription></DialogHeader>
          <DialogFooter><Button variant="outline" disabled={busy} onClick={() => setConfirming(false)}>Cancel</Button><Button disabled={busy} onClick={() => void run()}>Award memberships</Button></DialogFooter></DialogContent>
      </Dialog>
    </div>
  );
}
