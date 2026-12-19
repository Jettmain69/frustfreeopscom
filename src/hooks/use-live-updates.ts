import { ringDelay } from "@/lib/refresh";
import { useEffect, useRef } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/auth-context";

/** Fired on window when the server says something this member can see has changed. */
export const LIVE_EVENT = "ffo:live";
/** Lists that do not change when a task or a message does; they are left alone on a ring. */
const QUIET_KEYS = new Set(["avatar-url", "platform-flag", "admin-revenue", "worker-directory", "founding-member", "community-stats"]);

/**
 * Joins the member's private doorbell and the shared open-task bell (rung by the ring_users database trigger).
 * A ring carries no data: it refreshes the lists on screen and tells screens that load their own data to reload.
 * Mounted once, in AppHeader.
 */
export function useLiveUpdates() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const userId = user?.id;
  useEffect(() => {
    if (!userId) return;
    let timer: number | undefined;
    let dueAt = 0;
    // Several rings for one change (message + notification) collapse into one refresh.
    // A ring on the shared board reaches every member, so each device answers it at its own random moment;
    // a ring for this member alone still refreshes at once, and pulls a waiting shared refresh forward.
    const ring = (shared: boolean) => {
      const at = Date.now() + ringDelay(shared);
      if (timer !== undefined && dueAt <= at) return;
      window.clearTimeout(timer);
      dueAt = at;
      timer = window.setTimeout(() => {
        timer = undefined;
        void queryClient.invalidateQueries({ predicate: q => !QUIET_KEYS.has(String(q.queryKey[0])) });
        window.dispatchEvent(new Event(LIVE_EVENT));
      }, at - Date.now());
    };
    const channels = [`user:${userId}`, "board"].map(topic => {
      let joined = false;
      const shared = topic === "board";
      return supabase.channel(topic, { config: { private: true } })
        .on("broadcast", { event: "ring" }, () => ring(shared))
        // Rings sent while the connection was down are not replayed, so a reconnect refreshes once.
        .subscribe(status => { if (status !== "SUBSCRIBED") return; if (joined) ring(true); joined = true; });
    });
    return () => { window.clearTimeout(timer); channels.forEach(c => void supabase.removeChannel(c)); };
  }, [userId, queryClient]);
}

/** For screens that load their own data: runs `reload` whenever a live ring arrives. */
export function useLiveReload(reload: () => void) {
  const latest = useRef(reload);
  latest.current = reload;
  useEffect(() => {
    const run = () => { if (document.visibilityState === "visible") latest.current(); };
    window.addEventListener(LIVE_EVENT, run);
    // Rings that arrive while the tab is hidden are skipped, so coming back catches up once.
    document.addEventListener("visibilitychange", run);
    return () => { window.removeEventListener(LIVE_EVENT, run); document.removeEventListener("visibilitychange", run); };
  }, []);
}
