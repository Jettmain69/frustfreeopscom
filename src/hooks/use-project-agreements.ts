import { useQuery } from "@tanstack/react-query";
import { useLiveReload } from "@/hooks/use-live-updates";
import { supabase } from "@/integrations/supabase/client";
import { activityForRole, type DashboardRole } from "@/lib/dashboard-activity";
import { FALLBACK_REFRESH_MS } from "@/lib/refresh";

export function useProjectAgreements(userId?: string, role?: DashboardRole | null) {
  const query = useQuery({
    queryKey: ["pending-agreements", userId, role],
    enabled: !!userId && !!role,
    gcTime: 0,
    refetchInterval: FALLBACK_REFRESH_MS,
    queryFn: async () => {
      if (!userId || !role) return [];
      const { data, error } = await supabase.from("task_agreements").select("*").eq("status", "pending")
        .eq(role === "client" ? "client_id" : "worker_id", userId).order("created_at", { ascending: false });
      if (error) throw error;
      return activityForRole(data, userId, role);
    },
  });
  useLiveReload(() => { if (userId && role) void query.refetch(); });
  const mine = (a: NonNullable<typeof query.data>[number]) => role === "client" ? a.client_agreed_at : a.worker_agreed_at;
  const items = query.data ?? [];
  return { items, mine, load: query.refetch, pending: items.find(a => !mine(a)) };
}
