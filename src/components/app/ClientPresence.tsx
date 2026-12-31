import { QUICK_REFRESH_MS } from "@/lib/refresh";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { PresenceDot } from "@/components/app/WorkerCard";

export type ClientPresenceRow = { task_id: string; client_name: string; last_seen_at: string | null };

/** When the clients of these tasks were last active (task_client_presence: open tasks and tasks the worker is on). */
export const useClientPresence = (taskIds: string[]) => {
  const ids = [...taskIds].sort();
  return useQuery({
    queryKey: ["client-presence", ids.join(",")], enabled: ids.length > 0, refetchInterval: QUICK_REFRESH_MS,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("task_client_presence", { _task_ids: ids });
      if (error) throw error;
      return Object.fromEntries((data ?? []).map(r => [r.task_id, r as ClientPresenceRow])) as Record<string, ClientPresenceRow>;
    },
  });
};

export function ClientPresenceLine({ row }: { row: ClientPresenceRow | undefined }) {
  if (!row) return null;
  return <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground"><span>Client: <span className="font-medium text-foreground">{row.client_name}</span></span><PresenceDot lastSeen={row.last_seen_at} /></p>;
}

/** The posting client's name and active status for one task. */
export function ClientPresence({ taskId }: { taskId: string }) {
  const { data } = useClientPresence([taskId]);
  return <ClientPresenceLine row={data?.[taskId]} />;
}
