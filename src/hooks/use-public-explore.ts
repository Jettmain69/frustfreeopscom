import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { PublicExplore, PublicJourney } from "@/lib/connecting/public";

/** The visitor's data: only the allowlisted previews and totals from public_explore(). Never the member functions. */
export function usePublicExplore() {
  return useQuery({
    queryKey: ["public-explore"], staleTime: 60_000,
    queryFn: async () => { const { data, error } = await supabase.rpc("public_explore"); if (error) throw error; return data as unknown as PublicExplore; },
  });
}
export function usePublicJourney(id: string | null) {
  return useQuery({
    queryKey: ["public-journey", id], enabled: Boolean(id), retry: false,
    queryFn: async () => { const { data, error } = await supabase.rpc("public_journey", { _id: id! }); if (error) throw error; return (data ?? null) as unknown as PublicJourney | null; },
  });
}
