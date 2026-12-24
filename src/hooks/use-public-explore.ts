import { useEffect } from "react";
import { useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { PublicExplore, PublicJourney } from "@/lib/connecting/public";
import { FALLBACK_REFRESH_MS } from "@/lib/refresh";

/** Only a data-free doorbell is public; all refreshed data still comes from public_explore. */
export function subscribePublicExplore(queryClient: QueryClient) {
  let timer: number | undefined, joined = false;
  const ring = () => {
    timer ??= window.setTimeout(() => {
      timer = undefined;
      void queryClient.invalidateQueries({ queryKey: ["public-explore"] });
    }, 120);
  };
  const channel = supabase.channel("public-explore", { config: { private: true } })
    .on("broadcast", { event: "ring" }, ring)
    .subscribe(status => {
      if (status !== "SUBSCRIBED") return;
      const state = queryClient.getQueryState(["public-explore"]);
      if (joined || (state && state.fetchStatus !== "fetching" && Date.now() - state.dataUpdatedAt > 10_000)) ring();
      joined = true;
    });
  return () => { window.clearTimeout(timer); void supabase.removeChannel(channel); };
}

/** The visitor's data: only the allowlisted previews and totals from public_explore(). Never the member functions. */
export function usePublicExplore() {
  const queryClient = useQueryClient();
  useEffect(() => subscribePublicExplore(queryClient), [queryClient]);
  return useQuery({
    queryKey: ["public-explore"], staleTime: 60_000,
    refetchOnWindowFocus: true,
    refetchInterval: () => document.visibilityState === "visible" ? FALLBACK_REFRESH_MS : false,
    queryFn: async () => { const { data, error } = await supabase.rpc("public_explore"); if (error) throw error; return data as unknown as PublicExplore; },
  });
}
export function usePublicJourney(id: string | null) {
  return useQuery({
    queryKey: ["public-journey", id], enabled: Boolean(id), retry: false,
    queryFn: async () => { const { data, error } = await supabase.rpc("public_journey", { _id: id! }); if (error) throw error; return (data ?? null) as unknown as PublicJourney | null; },
  });
}
