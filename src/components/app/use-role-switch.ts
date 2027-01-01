import { useState } from "react";
import { toast } from "sonner";
import { useAuth } from "@/contexts/auth-context";

/** Switches the account between Client and Worker; offered only from the account menu and profile popup. */
export function useRoleSwitch() {
  const { role, switchRole } = useAuth();
  const [busy, setBusy] = useState(false);
  const other = role === "client" ? "worker" as const : "client" as const;
  const label = `Switch to ${other === "client" ? "Client" : "Professional"}`;
  const run = async () => {
    if (busy) return;
    setBusy(true);
    try { await switchRole(other); } catch { toast.error("Could not switch right now. Please try again."); } finally { setBusy(false); }
  };
  return { role, label, busy, run };
}
