import { Navigate, Outlet } from "react-router-dom";
import { LoaderCircle } from "lucide-react";
import { useAuth } from "@/contexts/auth-context";
import { workerPayoutVerified } from "@/lib/payouts";

export function WorkerOnboardingGate() {
  const { user, profile, role, teamRole, loading } = useAuth();
  if (loading) return <main className="workspace-theme flex min-h-screen items-center justify-center bg-background"><LoaderCircle className="animate-spin text-primary" aria-label="Loading account" /></main>;
  if (!user) return <Navigate to="/auth" replace />;
  if (role === "worker" && !workerPayoutVerified(profile)) return <Navigate to={teamRole ? "/admin" : "/payout-setup"} replace />;
  return <Outlet />;
}
