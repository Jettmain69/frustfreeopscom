import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { toast } from "@/hooks/use-toast";
import { useAuth } from "@/contexts/auth-context";
import { useConnectingFlags, type ConnectingFlagKey } from "@/hooks/use-connecting";

const ROWS: { key: ConnectingFlagKey; field: "enabled" | "effects" | "maintenance"; label: string; help: string }[] = [
  { key: "connecting_enabled", field: "enabled", label: "Connecting is on", help: "Off hides the section from the menu. Home, My Tasks, Wallet, posting and withdrawals keep working as before." },
  { key: "connecting_effects_enabled", field: "effects", label: "Cosmic effects", help: "Stars, nebula and shooting stars behind the globe, for everyone." },
  { key: "connecting_maintenance", field: "maintenance", label: "Maintenance mode", help: "Shows a maintenance notice instead of the globe." },
];

/** The three Connecting switches. Only super-admins can change them (admin_set_connecting_flag checks again). */
export function ConnectingSettings() {
  const { teamRole } = useAuth();
  const flags = useConnectingFlags();
  const [busy, setBusy] = useState(false);
  const canEdit = teamRole === "super_admin";
  const change = async (key: ConnectingFlagKey, value: boolean) => {
    setBusy(true);
    const { error } = await supabase.rpc("admin_set_connecting_flag", { _key: key, _enabled: value });
    setBusy(false);
    if (error) toast({ variant: "destructive", title: "Setting not saved", description: error.message });
    else { toast({ title: "Connecting setting saved" }); await flags.refetch(); }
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
    </div>
  );
}
