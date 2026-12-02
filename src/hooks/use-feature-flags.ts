import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/auth-context";

/** Platform-wide switch for the scheduled / high-value ($400+) flow. Reads as off until the server says otherwise. */
export function useHighValueEnabled() {
  const { user } = useAuth();
  const { data } = useQuery({
    queryKey: ["platform-flag", "high_value_tasks_enabled", user?.id],
    enabled: Boolean(user),
    staleTime: 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.from("platform_config").select("enabled").eq("key", "high_value_tasks_enabled").maybeSingle();
      if (error) throw error;
      return data?.enabled === true;
    },
  });
  return data === true;
}
