import { useCallback } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/contexts/auth-context";
import { callSettings, type AccountSettingsData } from "@/lib/account-settings";

/** The signed-in member's settings, read and written only through account_settings. Every save returns the fresh saved state. */
export function useAccountSettings() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const id = user?.id;
  const query = useQuery({ queryKey: ["account-settings", id], enabled: Boolean(id), queryFn: () => callSettings("get") });
  const run = useCallback(async (action: string, payload: Record<string, unknown> = {}) => {
    const data = await callSettings<AccountSettingsData>(action, payload);
    if (data && typeof data === "object" && "personal" in data) queryClient.setQueryData(["account-settings", id], data);
    return data;
  }, [queryClient, id]);
  const refresh = useCallback(() => queryClient.invalidateQueries({ queryKey: ["account-settings", id] }), [queryClient, id]);
  return { data: query.data, isLoading: query.isLoading, error: query.error as Error | null, run, refresh };
}
export type RunSettings = ReturnType<typeof useAccountSettings>["run"];
