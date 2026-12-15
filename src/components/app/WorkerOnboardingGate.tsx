import { Navigate, Outlet } from "react-router-dom";
import { LoaderCircle } from "lucide-react";
import { useAuth } from "@/contexts/auth-context";

/** Signed-in members only. Workers are not sent to payout setup here: that step starts when they send interest (usePayoutGate). */
export function WorkerOnboardingGate() {
  const { user, loading } = useAuth();
  if (loading) return <main className="workspace-theme flex min-h-screen items-center justify-center bg-background"><LoaderCircle className="animate-spin text-primary" aria-label="Loading account" /></main>;
  if (!user) return <Navigate to="/auth" replace />;
  return <Outlet />;
}
