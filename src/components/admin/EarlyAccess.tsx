import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { toast } from "@/hooks/use-toast";
import { useAuth } from "@/contexts/auth-context";

type Flag = { key: string; name: string; description: string; enabled: boolean; audience: string; roles: string[]; requires_pro: boolean; starts_at: string | null; ends_at: string | null; selected: { user_id: string; name: string | null; email: string | null }[] };
const AUDIENCES: Record<string, string> = { disabled: "Disabled", internal: "Internal testing (staff)", founding: "Founding members", selected: "Selected members", everyone: "All eligible members" };
const blank: Flag = { key: "", name: "", description: "", enabled: false, audience: "founding", roles: ["client", "worker"], requires_pro: false, starts_at: null, ends_at: null, selected: [] };
const local = (iso: string | null) => { if (!iso) return ""; const d = new Date(iso); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16); };

/** Early access switches. A switch only opens a feature whose code asks has_feature_access for this key; it never unlocks Pro tools, payments or staff rights. */
export function EarlyAccess() {
  const { teamRole } = useAuth();
  const allowed = teamRole === "super_admin";
  const { data, error, isLoading, refetch } = useQuery({
    queryKey: ["admin-feature-flags"], enabled: allowed,
    queryFn: async () => { const { data: result, error: failed } = await supabase.rpc("admin_feature_flags"); if (failed) throw failed; return result as unknown as Flag[]; },
  });
  const [draft, setDraft] = useState<(Flag & { isNew: boolean }) | null>(null);
  const [busy, setBusy] = useState(false), [problem, setProblem] = useState(""), [email, setEmail] = useState<Record<string, string>>({});
  if (!allowed) return <p className="pt-5 text-sm text-muted-foreground">Only super-admins can manage early access.</p>;
  if (error) return <p role="alert" className="pt-5 text-sm text-destructive">Early access features could not be loaded.</p>;
  if (isLoading || !data) return <p className="pt-5 text-sm text-muted-foreground">Loading…</p>;

  const save = async (f: Flag, close = true) => {
    setBusy(true); setProblem("");
    const { error: failed } = await supabase.rpc("admin_save_feature_flag", { _key: f.key, _name: f.name, _description: f.description, _enabled: f.enabled, _audience: f.audience, _roles: f.roles, _requires_pro: f.requires_pro,
      // Empty dates go as null (no limit); leaving the keys out would not match the function.
      _starts_at: f.starts_at as unknown as string, _ends_at: f.ends_at as unknown as string });
    setBusy(false);
    if (failed) { if (close) setProblem(failed.message); else toast({ variant: "destructive", title: "Not saved", description: failed.message }); return; }
    toast({ title: "Early access saved", description: "The change is in the Activity Log." });
    if (close) setDraft(null);
    await refetch();
  };
  const member = async (key: string, address: string, add: boolean) => {
    const { error: failed } = await supabase.rpc("admin_set_feature_user", { _key: key, _email: address, _add: add });
    if (failed) toast({ variant: "destructive", title: "Not changed", description: failed.message }); else { setEmail(e => ({ ...e, [key]: "" })); await refetch(); }
  };
  return (
    <div className="space-y-6 pt-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div><h2 className="text-xl font-semibold">Early access features</h2><p className="mt-1 max-w-2xl text-sm text-muted-foreground">Open a future feature to founding members before its general release. Founding membership never replaces a Pro requirement: tick "Needs Pro" for paid features. Switching a feature off takes effect at once.</p></div>
        <Button onClick={() => { setProblem(""); setDraft({ ...blank, isNew: true }); }}>Add feature</Button>
      </div>
      {!data.length && <p className="text-sm text-muted-foreground">No features have been added yet. Add one when a future feature is ready for early access.</p>}
      <div className="divide-y divide-border border-y border-border">
        {data.map(f => <div key={f.key} className="py-4">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="min-w-0"><p className="font-medium">{f.name} <span className="text-xs font-normal text-muted-foreground">({f.key})</span></p>{f.description && <p className="mt-1 text-sm text-muted-foreground">{f.description}</p>}
              <p className="mt-1 text-sm text-muted-foreground">{AUDIENCES[f.audience] ?? f.audience} · {f.roles.map(r => (r === "worker" ? "Professionals" : "Clients")).join(" and ")}{f.requires_pro ? " · Needs Pro" : ""}{f.starts_at ? ` · from ${new Date(f.starts_at).toLocaleString("en-GB")}` : ""}{f.ends_at ? ` · until ${new Date(f.ends_at).toLocaleString("en-GB")}` : ""}</p></div>
            <div className="flex items-center gap-3"><Label htmlFor={`flag-${f.key}`} className="text-sm">{f.enabled ? "On" : "Off"}</Label><Switch id={`flag-${f.key}`} checked={f.enabled} disabled={busy} onCheckedChange={v => void save({ ...f, enabled: v }, false)} /><Button size="sm" variant="outline" onClick={() => { setProblem(""); setDraft({ ...f, isNew: false }); }}>Edit</Button></div>
          </div>
          {f.audience === "selected" && <div className="mt-3 space-y-2 text-sm">
            {f.selected.map(u => <p key={u.user_id} className="flex flex-wrap items-center gap-2"><span>{u.name || "No name"} · {u.email}</span><Button size="sm" variant="ghost" onClick={() => u.email && void member(f.key, u.email, false)}>Remove</Button></p>)}
            <div className="flex flex-wrap items-end gap-2"><div><Label htmlFor={`flag-email-${f.key}`} className="sr-only">Member email</Label><Input id={`flag-email-${f.key}`} type="email" placeholder="member@example.com" className="w-64" value={email[f.key] ?? ""} onChange={e => setEmail(x => ({ ...x, [f.key]: e.target.value }))} /></div><Button size="sm" variant="outline" disabled={!email[f.key]?.trim()} onClick={() => void member(f.key, email[f.key], true)}>Add member</Button></div>
          </div>}
        </div>)}
      </div>
      <Dialog open={Boolean(draft)} onOpenChange={next => { if (!next && !busy) setDraft(null); }}>
        {draft && <DialogContent>
          <DialogHeader><DialogTitle>{draft.isNew ? "Add an early access feature" : `Edit ${draft.name}`}</DialogTitle><DialogDescription>The key is what the feature's code checks. It cannot be changed later.</DialogDescription></DialogHeader>
          <div className="space-y-4">
            <div><Label htmlFor="flag-key">Feature key</Label><Input id="flag-key" className="mt-1" placeholder="advanced_connecting_filters" disabled={!draft.isNew} value={draft.key} onChange={e => setDraft({ ...draft, key: e.target.value })} /></div>
            <div><Label htmlFor="flag-name">Name shown to members</Label><Input id="flag-name" className="mt-1" maxLength={80} value={draft.name} onChange={e => setDraft({ ...draft, name: e.target.value })} /></div>
            <div><Label htmlFor="flag-description">Description</Label><Textarea id="flag-description" className="mt-1" maxLength={500} value={draft.description} onChange={e => setDraft({ ...draft, description: e.target.value })} /></div>
            <div><Label htmlFor="flag-audience">Who gets it</Label><Select value={draft.audience} onValueChange={v => setDraft({ ...draft, audience: v })}><SelectTrigger id="flag-audience" className="mt-1"><SelectValue /></SelectTrigger><SelectContent>{Object.entries(AUDIENCES).map(([k, v]) => <SelectItem key={k} value={k}>{v}</SelectItem>)}</SelectContent></Select></div>
            <div className="flex flex-wrap gap-5">{(["client", "worker"] as const).map(r => <label key={r} className="flex items-center gap-2 text-sm"><Checkbox checked={draft.roles.includes(r)} onCheckedChange={v => setDraft({ ...draft, roles: v ? [...new Set([...draft.roles, r])] : draft.roles.filter(x => x !== r) })} />{r === "client" ? "Clients" : "Professionals"}</label>)}
              <label className="flex items-center gap-2 text-sm"><Checkbox checked={draft.requires_pro} onCheckedChange={v => setDraft({ ...draft, requires_pro: Boolean(v) })} />Needs Pro</label></div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div><Label htmlFor="flag-start">Starts (optional)</Label><Input id="flag-start" type="datetime-local" className="mt-1" value={local(draft.starts_at)} onChange={e => setDraft({ ...draft, starts_at: e.target.value ? new Date(e.target.value).toISOString() : null })} /></div>
              <div><Label htmlFor="flag-end">Ends (optional)</Label><Input id="flag-end" type="datetime-local" className="mt-1" value={local(draft.ends_at)} onChange={e => setDraft({ ...draft, ends_at: e.target.value ? new Date(e.target.value).toISOString() : null })} /></div>
            </div>
            <label className="flex items-center gap-2 text-sm"><Checkbox checked={draft.enabled} onCheckedChange={v => setDraft({ ...draft, enabled: Boolean(v) })} />Switched on</label>
            {problem && <p role="alert" className="text-sm text-destructive">{problem}</p>}
          </div>
          <DialogFooter><Button variant="outline" disabled={busy} onClick={() => setDraft(null)}>Cancel</Button><Button disabled={busy} onClick={() => void save(draft)}>Save</Button></DialogFooter>
        </DialogContent>}
      </Dialog>
    </div>
  );
}
