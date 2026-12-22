import { FALLBACK_REFRESH_MS } from "@/lib/refresh";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/contexts/auth-context";
import { fixedHiringRpc } from "@/lib/fixed-hiring-rpc";
import { useLiveReload } from "@/hooks/use-live-updates";
import type { BoardHiring, Project } from "@/lib/fixed-hiring";

export function useBoardHiring(ids: string[]) {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["fixed-board", user?.id, ids],
    enabled: !!user && ids.length > 0,
    queryFn: async () => {
      const { data, error } = await fixedHiringRpc("fixed_board", { _ids: ids });
      if (error) throw error;
      return data as unknown as Record<string, BoardHiring>;
    },
    refetchInterval: FALLBACK_REFRESH_MS,
  });
}

export function useMyProjects() {
  const { user } = useAuth();
  const query = useQuery({
    queryKey: ["fixed-projects", user?.id],
    enabled: !!user,
    gcTime: 0,
    queryFn: async () => {
      const { data, error } = await fixedHiringRpc("my_fixed_projects");
      if (error) throw error;
      return data as unknown as Record<string, Project>;
    },
    refetchInterval: FALLBACK_REFRESH_MS,
  });
  useLiveReload(() => { if (user) void query.refetch(); });
  return query;
}
