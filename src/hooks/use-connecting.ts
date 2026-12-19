import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/auth-context";
import { FALLBACK_REFRESH_MS } from "@/lib/refresh";
import type { Overview } from "@/lib/connecting/geo";

const KEYS = ["connecting_enabled", "connecting_effects_enabled", "connecting_maintenance", "public_connecting_enabled"] as const;
export type ConnectingFlagKey = (typeof KEYS)[number];

/** The three Connecting switches (platform_config). Everything reads as off until the server answers. */
export function useConnectingFlags() {
  const { user } = useAuth();
  const { data, isLoading, refetch } = useQuery({
    queryKey: ["platform-flag", "connecting", user?.id],
    enabled: Boolean(user),
    staleTime: 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.from("platform_config").select("key,enabled").in("key", [...KEYS]);
      if (error) throw error;
      return Object.fromEntries((data ?? []).map(row => [row.key, row.enabled === true])) as Partial<Record<ConnectingFlagKey, boolean>>;
    },
  });
  return { loading: isLoading, enabled: data?.connecting_enabled === true, effects: data?.connecting_effects_enabled === true, maintenance: data?.connecting_maintenance === true, publicSite: data?.public_connecting_enabled === true, refetch };
}

/**
 * Everything the globe shows for this member, from the one read-only connecting_overview function.
 * Live rings (use-live-updates) refresh it at once; the timer is only the safety net for a missed ring.
 */
export function useConnectingOverview(enabled: boolean) {
  const { user, role } = useAuth();
  return useQuery({
    queryKey: ["connecting-overview", user?.id, role],
    enabled: Boolean(user) && enabled,
    refetchInterval: FALLBACK_REFRESH_MS,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("connecting_overview");
      if (error) throw error;
      return data as unknown as Overview;
    },
  });
}
