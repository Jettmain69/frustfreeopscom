import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { CommunityStats, FoundingStatus } from "@/lib/founding";

const KEY = ["community-stats"];

/**
 * The homepage totals (numbers only, from community_stats). `live` is true only while the doorbell channel is joined,
 * so the page never claims live updates it is not receiving; a slow refresh covers the rest.
 */
export function useCommunityStats() {
  const queryClient = useQueryClient();
  const [joined, setJoined] = useState(false);
  const query = useQuery({
    queryKey: KEY, staleTime: 30_000, refetchOnWindowFocus: true,
    refetchInterval: () => (document.visibilityState === "visible" ? 120_000 : false),
    queryFn: async () => { const { data, error } = await supabase.rpc("community_stats"); if (error) throw error; return data as unknown as CommunityStats; },
  });
  useEffect(() => {
    let timer: number | undefined, seen = false;
    // A ring reaches every open homepage, so each one answers at its own moment, and a burst refreshes once.
    const ring = () => { timer ??= window.setTimeout(() => { timer = undefined; void queryClient.invalidateQueries({ queryKey: KEY }); }, 1_000 + Math.random() * 3_000); };
    const channel = supabase.channel("community", { config: { private: true } })
      .on("broadcast", { event: "ring" }, ring)
      .subscribe(status => { const ok = status === "SUBSCRIBED"; setJoined(ok); if (ok) { if (seen) ring(); seen = true; } });
    return () => { window.clearTimeout(timer); void supabase.removeChannel(channel); };
  }, [queryClient]);
  return { stats: query.data, failed: query.isError, live: joined && query.isSuccess };
}

/** The signed-in member's own founding standing; asking also claims a place they already qualify for. */
export function useFoundingStatus(userId: string | undefined) {
  return useQuery({
    queryKey: ["founding-status", userId], enabled: Boolean(userId), staleTime: 60_000,
    queryFn: async () => { const { data, error } = await supabase.rpc("founding_status"); if (error) throw error; return data as unknown as FoundingStatus; },
  });
}

// Badge lookups from one screen are collected into a single request.
let waiting = new Map<string, ((member: boolean) => void)[]>();
let flushTimer: number | undefined;
async function flush() {
  const batch = waiting; waiting = new Map(); flushTimer = undefined;
  const { data } = await supabase.from("founding_members").select("user_id").in("user_id", [...batch.keys()]);
  const members = new Set((data ?? []).map(r => r.user_id));
  batch.forEach((resolvers, id) => resolvers.forEach(resolve => resolve(members.has(id))));
}
const lookup = (id: string) => new Promise<boolean>(resolve => {
  const list = waiting.get(id); if (list) list.push(resolve); else waiting.set(id, [resolve]);
  flushTimer ??= window.setTimeout(() => void flush(), 20);
});
/** Whether a member currently holds the Founding Member badge. */
export function useIsFoundingMember(userId: string | null | undefined) {
  return useQuery({ queryKey: ["founding-member", userId], enabled: Boolean(userId), staleTime: 10 * 60_000, queryFn: () => lookup(userId!) }).data === true;
}
