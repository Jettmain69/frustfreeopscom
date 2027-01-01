import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { toast } from "@/hooks/use-toast";
import { useAuth } from "@/contexts/auth-context";
import { useConnectingFlags, type ConnectingFlagKey } from "@/hooks/use-connecting";
import { useQuery, useQueryClient } from "@tanstack/react-query";

const ROWS: { key: ConnectingFlagKey; field: "enabled" | "effects" | "maintenance" | "publicSite"; label: string; help: string }[] = [
  { key: "connecting_enabled", field: "enabled", label: "Connecting is on", help: "Off hides the section from the menu. Home, My Tasks, Wallet, posting and withdrawals keep working as before." },
  { key: "connecting_effects_enabled", field: "effects", label: "Cosmic effects", help: "Stars, nebula and shooting stars behind the globe, for everyone." },
  { key: "public_connecting_enabled", field: "publicSite", label: "Public globe on the website", help: "Shows the globe on the homepage and the public Connecting page to visitors without an account. Off returns the homepage to text and buttons only and hides every public task preview." },
  { key: "connecting_maintenance", field: "maintenance", label: "Maintenance mode", help: "Shows a maintenance notice instead of the globe." },
];

/** The three Connecting switches. Only super-admins can change them (admin_set_connecting_flag checks again). */
export function ConnectingSettings() {
  const { teamRole } = useAuth();
  const flags = useConnectingFlags();
  const [busy, setBusy] = useState(false);
  const queryClient = useQueryClient();
  const canEdit = teamRole === "super_admin";
  const change = async (key: ConnectingFlagKey, value: boolean) => {
    setBusy(true);
    const { error } = await supabase.rpc("admin_set_connecting_flag", { _key: key, _enabled: value });
    setBusy(false);
    if (error) toast({ variant: "destructive", title: "Setting not saved", description: error.message });
    else { toast({ title: "Connecting setting saved" }); await flags.refetch(); void queryClient.invalidateQueries({ queryKey: ["public-explore"] }); }
  };
  return (
    <div className="space-y-4 pt-5">
      <h2 className="text-xl font-semibold">Connecting</h2>
      {!canEdit && <p className="text-sm text-muted-foreground">Only super-admins can change these settings.</p>}
      <div className="divide-y divide-border border-y border-border">
        {ROWS.map(row => (
          <div key={row.key} className="flex items-center justify-between gap-6 py-4">
            <div><Label htmlFor={row.key} className="text-sm font-medium">{row.label}</Label><p className="mt-1 text-sm text-muted-foreground">{row.help}</p></div>
            <Switch id={row.key} checked={flags[row.field]} disabled={!canEdit || busy || flags.loading} onCheckedChange={value => void change(row.key, value)} />
          </div>
        ))}
      </div>
      <FunnelReport />
    </div>
  );
}

const EVENT_LABELS: Record<string, string> = { homepage_view: "Homepage visitors", globe_loaded: "Globe loaded", globe_interaction: "Used the globe", country_selected: "Selected a country", task_preview_opened: "Opened a task preview",
  sample_journey_started: "Started the sample project", sample_journey_completed: "Finished the sample project", post_task_cta_clicked: "Clicked Post a Task", find_work_cta_clicked: "Clicked Find Work", interest_cta_clicked: "Clicked I'm Interested", registration_started: "Started registration" };
const ACCOUNT_LABELS: Record<string, string> = { registration_completed: "Registered", email_verified: "Email confirmed", payout_setup_completed: "Payout setup completed", first_interest_submitted: "First interest sent", first_task_published: "First task published", first_project_completed: "First project completed" };
type Report = { days: number; events: { name: string; role: string | null; count: number }[]; sources: { source: string; campaign: string | null; visitors: number }[]; accounts: Record<"client" | "worker", Record<string, number | null>> };

/** Totals only. Visitor steps are counted once per visitor; account milestones come from the real records. */
function FunnelReport() {
  const [days, setDays] = useState(30);
  const { data, error, isLoading } = useQuery({ queryKey: ["admin-funnel-report", days], queryFn: async () => { const { data: report, error: failed } = await supabase.rpc("admin_funnel_report", { _days: days }); if (failed) throw failed; return report as unknown as Report; } });
  const total = (name: string) => (data?.events ?? []).filter(e => e.name === name).reduce((n, e) => n + e.count, 0);
  const byRole = (name: string, role: string) => (data?.events ?? []).find(e => e.name === name && e.role === role)?.count ?? 0;
  return (
    <section className="space-y-4 border-t border-border pt-6" aria-labelledby="funnel-heading">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 id="funnel-heading" className="text-lg font-semibold">Registration funnel</h3>
        <select aria-label="Period" value={days} onChange={e => setDays(Number(e.target.value))} className="h-9 rounded-md border border-input bg-background px-3 text-sm">{[7, 30, 90].map(d => <option key={d} value={d}>Last {d} days</option>)}</select>
      </div>
      {error ? <p role="alert" className="text-sm text-destructive">The report could not be loaded.</p> : isLoading || !data ? <p className="text-sm text-muted-foreground">Loading…</p> : <>
        <div className="grid gap-6 lg:grid-cols-2">
          <table className="w-full text-left text-sm"><caption className="mb-2 text-left font-medium">Visitors (each counted once per step)</caption>
            <thead><tr className="border-b border-border text-muted-foreground"><th scope="col" className="py-2 font-medium">Step</th><th scope="col" className="py-2 text-right font-medium">Visitors</th><th scope="col" className="py-2 text-right font-medium">As client</th><th scope="col" className="py-2 text-right font-medium">As professional</th></tr></thead>
            <tbody>{Object.entries(EVENT_LABELS).map(([name, label]) => <tr key={name} className="border-b border-border/60"><td className="py-2">{label}</td><td className="py-2 text-right tabular-nums">{total(name)}</td><td className="py-2 text-right tabular-nums">{byRole(name, "client") || "–"}</td><td className="py-2 text-right tabular-nums">{byRole(name, "worker") || "–"}</td></tr>)}</tbody></table>
          <table className="w-full text-left text-sm"><caption className="mb-2 text-left font-medium">Accounts (from real records)</caption>
            <thead><tr className="border-b border-border text-muted-foreground"><th scope="col" className="py-2 font-medium">Milestone</th><th scope="col" className="py-2 text-right font-medium">Clients</th><th scope="col" className="py-2 text-right font-medium">Professionals</th></tr></thead>
            <tbody>{Object.entries(ACCOUNT_LABELS).map(([name, label]) => <tr key={name} className="border-b border-border/60"><td className="py-2">{label}</td><td className="py-2 text-right tabular-nums">{data.accounts?.client?.[name] ?? "–"}</td><td className="py-2 text-right tabular-nums">{data.accounts?.worker?.[name] ?? "–"}</td></tr>)}</tbody></table>
        </div>
        {data.sources.length > 0 && <table className="w-full max-w-xl text-left text-sm"><caption className="mb-2 text-left font-medium">Campaign sources</caption><tbody>{data.sources.map(s => <tr key={`${s.source}:${s.campaign}`} className="border-b border-border/60"><td className="py-2">{s.source}{s.campaign ? ` · ${s.campaign}` : ""}</td><td className="py-2 text-right tabular-nums">{s.visitors}</td></tr>)}</tbody></table>}
        <p className="text-xs text-muted-foreground">Visitors who ask not to be tracked are not counted. No task text, amounts or personal details are recorded.</p>
      </>}
    </section>
  );
}
