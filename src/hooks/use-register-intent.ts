import { useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "@/contexts/auth-context";
import { intentDestination, loadIntent, saveIntent, type Intent } from "@/lib/intent";
import { track, type FunnelEvent } from "@/lib/funnel";

/**
 * One way for every public button to start registration: remember what the visitor meant to do, then open the
 * existing sign-up for that role. A signed-in member goes straight to the matching page instead.
 */
export function useRegisterIntent() {
  const navigate = useNavigate();
  const { user, role } = useAuth();
  return useCallback((intent: Omit<Intent, "at" | "resumed">, event?: FunnelEvent) => {
    saveIntent(intent);
    if (event) track(event, intent.role);
    if (user && role) { navigate(intentDestination(loadIntent(), role) ?? "/dashboard"); return; }
    track("registration_started", intent.role);
    navigate(`/auth?mode=signup&role=${intent.role}`);
  }, [navigate, user, role]);
}
