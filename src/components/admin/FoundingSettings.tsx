import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { toast } from "@/hooks/use-toast";
import { useAuth } from "@/contexts/auth-context";
import type { CommunityStats } from "@/lib/founding";

type Member = { role: "client" | "worker"; seat: number; awarded_at: string; revoked_at: string | null; revoke_reason: string | null };
type Account = { user_id: string; name: string | null; email: string | null; joined_at: string; roles: string[]; staff: boolean; banned: boolean; confirmed: boolean; excluded_reason: string | null; missing: string[]; member: Member | null };
type Overview = { enabled: boolean; completed_at: string | null; client_cap: number; worker_cap: number; client_awarded: number; worker_awarded: number; client_remaining: number; worker_remaining: number; excluded_count: number; stats: CommunityStats; accounts: Account[] };
type Action = { account: Account; kind: "exclude" | "include" | "remove" | "restore" };

const ACTIONS: Record<Action["kind"], { title: string; text: string; button: string }> = {
  exclude: { title: "Mark as a test account", text: "This account leaves every homepage total and loses any Founding Member badge. The account itself is not changed.", button: "Mark as test" },
  include: { title: "Count this account again", text: "This account returns to the homepage totals. A badge that was removed is not handed back by this step.", button: "Count again" },
  remove: { title: "Remove the Founding Member badge", text: "Use this for an incorrect or fraudulent allocation. The place becomes available again while the campaign is running; after completion, reopen the campaign to offer it.", button: "Remove badge" },
  restore: { title: "Restore the Founding Member badge", text: "The account must still qualify and its allocation must have a place left.", button: "Restore badge" },
};
const MISSING: Record<string, string> = { email: "email not confirmed", name: "no name", country: "no country", terms: "Terms not accepted" };
const roleName = (r: string) => (r === "worker" ? "Freelancer" : "Client");

function standing(a: Account) {
  if (a.excluded_reason) return `Test account: ${a.excluded_reason}`;
  if (a.staff) return "Staff (never counted)";
  if (a.banned) return "Banned or suspended (not counted)";
  if (!a.confirmed) return "Email not confirmed (not counted)";
  return "Counted";
}

/** Founding-member campaign controls, allocations and the accounts behind the homepage totals. Super-admins only; every change is logged. */
export function FoundingSettings() {
  const { teamRole } = useAuth();
  const queryClient = useQueryClient();
  const canEdit = teamRole === "super_admin";
  const [search, setSearch] = useState("");
  const [term, setTerm] = useState("");
  useEffect(() => { const id = window.setTimeout(() => setTerm(search.trim()), 300); return () => window.clearTimeout(id); }, [search]);
  const { data, error, isLoading, refetch } = useQuery({
    queryKey: ["admin-founding", term], enabled: canEdit, placeholderData: previous => previous,
    queryFn: async () => { const { data: result, error: failed } = await supabase.rpc("admin_founding_overview", { _search: term || undefined }); if (failed) throw failed; return result as unknown as Overview; },
  });
  const [caps, setCaps] = useState<{ client: string; worker: string } | null>(null);
  useEffect(() => { if (data) setCaps({ client: String(data.client_cap), worker: String(data.worker_cap) }); }, [data?.client_cap, data?.worker_cap]); // eslint-disable-line react-hooks/exhaustive-deps
  const [busy, setBusy] = useState(false);
  const [action, setAction] = useState<Action | null>(null);
  const [reason, setReason] = useState("");
  const [problem, setProblem] = useState("");
  const refresh = async () => { await refetch(); void queryClient.invalidateQueries({ queryKey: ["community-stats"] }); void queryClient.invalidateQueries({ queryKey: ["founding-member"] }); };

  if (!canEdit) return <p className="pt-5 text-sm text-muted-foreground">Only super-admins can manage the founding-member campaign.</p>;
  if (error) return <p role="alert" className="pt-5 text-sm text-destructive">The founding-member campaign could not be loaded.</p>;
  if (isLoading || !data || !caps) return <p className="pt-5 text-sm text-muted-foreground">Loading…</p>;

  const saveCampaign = async (next: { enabled?: boolean; completed?: boolean }) => {
    const client = Number(caps.client), worker = Number(caps.worker);
    if (!Number.isInteger(client) || !Number.isInteger(worker) || client < 0 || worker < 0) { toast({ variant: "destructive", title: "Enter whole numbers for both allocations" }); return; }
    setBusy(true);
    const { error: failed } = await supabase.rpc("admin_set_founding_campaign", { _enabled: next.enabled ?? data.enabled, _client_cap: client, _worker_cap: worker, _completed: next.completed ?? Boolean(data.completed_at) });
    setBusy(false);
    if (failed) toast({ variant: "destructive", title: "Campaign not saved", description: failed.message });
    else { toast({ title: "Campaign saved", description: "The change is in the Activity Log." }); await refresh(); }
  };
  const confirm = async () => {
    if (!action) return;
    if (!reason.trim()) { setProblem("Enter a reason. It is kept in the Activity Log."); return; }
    setBusy(true); setProblem("");
    const id = action.account.user_id, why = reason.trim();
    const { error: failed } = action.kind === "exclude" || action.kind === "include"
      ? await supabase.rpc("admin_set_community_exclusion", { _user: id, _excluded: action.kind === "exclude", _reason: why })
      : await supabase.rpc("admin_review_founding_member", { _user: id, _restore: action.kind === "restore", _reason: why });
    setBusy(false);
    if (failed) { setProblem(failed.message); return; }
    toast({ title: "Saved", description: "The change and its reason are in the Activity Log." });
    setAction(null); setReason("");
    await refresh();
  };
  const open = (account: Account, kind: Action["kind"]) => { setProblem(""); setReason(""); setAction({ account, kind }); };
  const state = !data.enabled ? "Switched off" : data.completed_at ? `Completed on ${new Date(data.completed_at).toLocaleDateString()}` : "Running";

  return (
    <div className="space-y-6 pt-5">
      <div><h2 className="text-xl font-semibold">Founding members</h2><p className="mt-1 text-sm text-muted-foreground">Campaign: {state}. Homepage totals now: {data.stats.clients} clients, {data.stats.freelancers} freelancers, {data.stats.projects} projects completed.</p></div>
      <dl className="grid gap-4 sm:grid-cols-2">
        {[["Client memberships", data.client_awarded, data.client_cap, data.client_remaining], ["Freelancer memberships", data.worker_awarded, data.worker_cap, data.worker_remaining]].map(([label, awarded, cap, left]) =>
          <div key={String(label)} className="rounded-lg border border-border bg-card p-5"><dt className="text-sm font-medium text-muted-foreground">{label}</dt><dd className="mt-2 text-2xl font-semibold tabular-nums">{awarded} of {cap} awarded</dd><dd className="mt-1 text-sm text-muted-foreground">{left} remaining</dd></div>)}
      </dl>
      <div className="divide-y divide-border border-y border-border">
        <div className="flex items-center justify-between gap-6 py-4">
          <div><Label htmlFor="founding-enabled" className="text-sm font-medium">Campaign is on</Label><p className="mt-1 text-sm text-muted-foreground">Off stops new memberships and shows the "Our Growing Community" wording. Existing badges stay.</p></div>
          <Switch id="founding-enabled" checked={data.enabled} disabled={busy} onCheckedChange={value => void saveCampaign({ enabled: value })} />
        </div>
        <div className="flex flex-wrap items-end gap-4 py-4">
          <div><Label htmlFor="founding-client-cap">Client allocation</Label><Input id="founding-client-cap" inputMode="numeric" className="mt-1 w-32" value={caps.client} onChange={e => setCaps({ ...caps, client: e.target.value })} /></div>
          <div><Label htmlFor="founding-worker-cap">Freelancer allocation</Label><Input id="founding-worker-cap" inputMode="numeric" className="mt-1 w-32" value={caps.worker} onChange={e => setCaps({ ...caps, worker: e.target.value })} /></div>
          <Button variant="outline" disabled={busy} onClick={() => void saveCampaign({})}>Save allocations</Button>
        </div>
        <div className="flex items-center justify-between gap-6 py-4">
          <div><p className="text-sm font-medium">Campaign completion</p><p className="mt-1 text-sm text-muted-foreground">It completes by itself when both allocations are filled. Reopening awards remaining places to members who already qualify, in the order they qualified.</p></div>
          <Button variant="outline" disabled={busy} onClick={() => void saveCampaign({ completed: !data.completed_at })}>{data.completed_at ? "Reopen campaign" : "Mark as complete"}</Button>
        </div>
      </div>
      <section aria-labelledby="founding-accounts" className="space-y-3">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div><h3 id="founding-accounts" className="text-lg font-semibold">Accounts</h3><p className="text-sm text-muted-foreground">{data.excluded_count} marked as test accounts. Showing the newest 100{term ? " that match" : ""}.</p></div>
          <div><Label htmlFor="founding-search" className="sr-only">Search accounts</Label><Input id="founding-search" type="search" placeholder="Search name or email" className="w-64" value={search} onChange={e => setSearch(e.target.value)} /></div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[46rem] text-left text-sm">
            <thead><tr className="border-b border-border text-muted-foreground"><th scope="col" className="py-2 pr-3 font-medium">Account</th><th scope="col" className="py-2 pr-3 font-medium">In the totals</th><th scope="col" className="py-2 pr-3 font-medium">Founding membership</th><th scope="col" className="py-2 text-right font-medium">Actions</th></tr></thead>
            <tbody>
              {!data.accounts.length && <tr><td colSpan={4} className="py-5 text-muted-foreground">No accounts match.</td></tr>}
              {data.accounts.map(a => <tr key={a.user_id} className="border-b border-border/60 align-top">
                <td className="py-3 pr-3"><p className="break-words font-medium">{a.name || "No name"}</p><p className="break-all text-muted-foreground">{a.email}</p><p className="text-xs text-muted-foreground">{a.roles.map(roleName).join(", ") || "No role"} · joined {new Date(a.joined_at).toLocaleDateString()}</p></td>
                <td className="py-3 pr-3">{standing(a)}</td>
                <td className="py-3 pr-3">{!a.member ? (a.missing.length ? `Not yet: ${a.missing.map(m => MISSING[m] ?? m).join(", ")}` : "None")
                  : a.member.revoked_at ? <><p>Removed · {roleName(a.member.role)} place {a.member.seat}</p><p className="text-xs text-muted-foreground">{a.member.revoke_reason}</p></>
                  : <p>{roleName(a.member.role)} place {a.member.seat} · {new Date(a.member.awarded_at).toLocaleDateString()}</p>}</td>
                <td className="py-3 text-right"><div className="flex flex-wrap justify-end gap-2">
                  {a.excluded_reason ? <Button size="sm" variant="outline" onClick={() => open(a, "include")}>Count again</Button> : <Button size="sm" variant="outline" onClick={() => open(a, "exclude")}>Mark as test</Button>}
                  {a.member && (a.member.revoked_at ? <Button size="sm" variant="outline" onClick={() => open(a, "restore")}>Restore badge</Button> : <Button size="sm" variant="outline" onClick={() => open(a, "remove")}>Remove badge</Button>)}
                </div></td>
              </tr>)}
            </tbody>
          </table>
        </div>
      </section>
      <Dialog open={Boolean(action)} onOpenChange={next => { if (!next && !busy) setAction(null); }}>
        {action && <DialogContent>
          <DialogHeader><DialogTitle>{ACTIONS[action.kind].title}</DialogTitle><DialogDescription>{action.account.name || action.account.email}. {ACTIONS[action.kind].text}</DialogDescription></DialogHeader>
          <div><Label htmlFor="founding-reason">Reason</Label><Textarea id="founding-reason" className="mt-1" maxLength={500} value={reason} onChange={e => setReason(e.target.value)} />{problem && <p role="alert" className="mt-2 text-sm text-destructive">{problem}</p>}</div>
          <DialogFooter><Button variant="outline" disabled={busy} onClick={() => setAction(null)}>Cancel</Button><Button disabled={busy} onClick={() => void confirm()}>{ACTIONS[action.kind].button}</Button></DialogFooter>
        </DialogContent>}
      </Dialog>
    </div>
  );
}
