import { LIVE_CATCH_UP_MS, ringDelay } from "@/lib/refresh";
import { ringFrom, ringsRefreshList, ringsTouchChat, ringsTouchOwnWork, type Ring } from "@/lib/live-rings";
import { useEffect, useRef } from "react";
import { useQueryClient, type QueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/auth-context";

/** Fired on window when the server says something this member can see has changed. */
export const LIVE_EVENT = "ffo:live";
/** What the event is about; any other event (a return to the tab, a timer) may have missed anything. */
export const eventRings = (event?: Event): Ring[] => event?.type === LIVE_EVENT ? (event as CustomEvent<Ring[]>).detail : ["all"];

/**
 * Joins the member's private doorbell and the shared open-task bell (rung by the ring_users database trigger).
 * A ring carries no data, only the kind of change: it refreshes the lists that kind can affect and tells screens that load their own data.
 */
export function subscribeLiveUpdates(queryClient: QueryClient, userId: string) {
  let timer: number | undefined;
  let dueAt = 0;
  let waiting: Ring[] = [];
  let hiddenAt = document.visibilityState === "visible" ? 0 : Date.now();
  const startedAt = Date.now();
  const refreshLists = (rings: Ring[]) => { if (rings.length) void queryClient.invalidateQueries({ predicate: q => ringsRefreshList(rings, String(q.queryKey[0])) }); };
  const answer = () => {
    timer = undefined;
    // A tab nobody is looking at keeps its rings and answers them once, when it is opened again.
    if (document.visibilityState !== "visible" || !waiting.length) return;
    const rings = waiting;
    waiting = [];
    refreshLists(rings);
    window.dispatchEvent(new CustomEvent(LIVE_EVENT, { detail: rings }));
  };
  // Several rings for one change (message + notification) collapse into one refresh.
  // A ring on the shared board reaches every member, so each device answers it at its own random moment;
  // a ring for this member alone still refreshes at once, and pulls a waiting shared refresh forward.
  const ring = (kind: Ring, shared: boolean) => {
    if (!waiting.includes(kind)) waiting.push(kind);
    const at = Date.now() + ringDelay(shared);
    if (timer !== undefined && dueAt <= at) return;
    window.clearTimeout(timer);
    dueAt = at;
    timer = window.setTimeout(answer, at - Date.now());
  };
  const onVisibility = () => {
    if (document.visibilityState !== "visible") { hiddenAt = Date.now(); return; }
    // A sleeping device can drop its connection without noticing, so a longer absence refreshes the whole screen once.
    const missed: Ring[] = Date.now() - hiddenAt >= LIVE_CATCH_UP_MS ? ["all"] : waiting;
    waiting = [];
    // Screens that load their own data already reload on this same event.
    refreshLists(missed);
  };
  document.addEventListener("visibilitychange", onVisibility);
  const joined = new Set<string>();
  const topics = [`user:${userId}`, "board"];
  const channels = topics.map(topic => {
    let before = false;
    const shared = topic === "board";
    return supabase.channel(topic, { config: { private: true } })
      .on("broadcast", { event: "ring" }, message => ring(ringFrom(shared, message.payload), shared))
      // Rings sent while the connection was down are not replayed, so a reconnect (or a slow first join) refreshes once.
      .subscribe(status => {
        if (status !== "SUBSCRIBED") { joined.delete(topic); return; }
        if (before || Date.now() - startedAt > 10_000) ring("all", true);
        before = true;
        joined.add(topic);
      });
  });
  // Without a live connection the screen falls back to checking every minute.
  const catchUp = window.setInterval(() => { if (joined.size < topics.length) { waiting = ["all"]; answer(); } }, LIVE_CATCH_UP_MS);
  return () => {
    window.clearTimeout(timer);
    window.clearInterval(catchUp);
    document.removeEventListener("visibilitychange", onVisibility);
    channels.forEach(c => void supabase.removeChannel(c));
  };
}

/** Mounted once, in AppHeader. */
export function useLiveUpdates() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const userId = user?.id;
  useEffect(() => userId ? subscribeLiveUpdates(queryClient, userId) : undefined, [userId, queryClient]);
}

/** For screens that load one of the member's own projects or chats: runs `reload` whenever a live ring can have changed it. */
export function useLiveReload(reload: () => void) {
  const latest = useRef(reload);
  latest.current = reload;
  useEffect(() => {
    const run = (event: Event) => {
      const rings = eventRings(event);
      if (document.visibilityState === "visible" && (ringsTouchOwnWork(rings) || ringsTouchChat(rings))) latest.current();
    };
    window.addEventListener(LIVE_EVENT, run);
    // Rings that arrive while the tab is hidden are skipped, so coming back catches up once.
    document.addEventListener("visibilitychange", run);
    return () => { window.removeEventListener(LIVE_EVENT, run); document.removeEventListener("visibilitychange", run); };
  }, []);
}
