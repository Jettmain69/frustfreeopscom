import { FALLBACK_REFRESH_MS } from "@/lib/refresh";
import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useLocation } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/auth-context";
import { countPostedAfter } from "@/lib/tasks";

const seenKey = (userId: string) => `ffo-dashtask-seen-${userId}`;
const read = (key: string) => { try { return window.localStorage.getItem(key); } catch { return null; } };

/**
 * The number beside Dashtask in the menu: open Dashtask tasks posted since this member last opened the section on this device.
 * It shares the Dashtask board's query, so the list is fetched once; opening /fast marks everything listed as seen.
 */
export function useDashtaskNew(): number {
  const { user, role, teamRole } = useAuth();
  const { pathname } = useLocation();
  const onBoard = pathname === "/fast";
  const key = user ? seenKey(user.id) : null;
  const { data } = useQuery({
    queryKey: ["open-task-board", true],
    enabled: Boolean(user) && (role !== "client" || Boolean(teamRole)),
    refetchInterval: FALLBACK_REFRESH_MS,
    queryFn: async () => { const { data, error } = await supabase.rpc("open_task_board", { _fast: true }); if (error) throw error; return data as unknown as { created_at: string }[]; },
  });
  const [seenAt, setSeenAt] = useState<string | null>(null);
  useEffect(() => { setSeenAt(key ? read(key) : null); }, [key]);
  useEffect(() => {
    if (!key || !onBoard || !data?.length) return;
    const newest = data.reduce((max, t) => (t.created_at > max ? t.created_at : max), data[0].created_at);
    try { window.localStorage.setItem(key, newest); } catch { /* private mode: the number just stays until the next visit */ }
    setSeenAt(newest);
  }, [key, onBoard, data]);
  return onBoard ? 0 : countPostedAfter(data ?? [], seenAt);
}
