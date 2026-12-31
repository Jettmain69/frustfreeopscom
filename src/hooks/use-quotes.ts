import { FALLBACK_REFRESH_MS } from "@/lib/refresh";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/auth-context";
import { canUseQuotations, type QuoteRequest } from "@/lib/quotes";

export const quoteCenterKey = (userId?: string) => ["quote-center", userId];

/** All workers and Pro clients (others get no list). Quotation requests the member may see: their own, every open one, and any they have a conversation in. */
export function useQuoteCenter() {
  const { user, profile, role } = useAuth();
  return useQuery({
    queryKey: [...quoteCenterKey(user?.id), role, profile?.plan], enabled: Boolean(user) && canUseQuotations(profile?.plan, role), refetchInterval: FALLBACK_REFRESH_MS,
    queryFn: async () => { const { data, error } = await supabase.rpc("quote_center"); if (error) throw error; return (data ?? []) as unknown as QuoteRequest[]; },
  });
}

/** Quotation requests the member marked "Not Interested" (hidden_quote_requests, own rows only), with hide and restore. */
export function useHiddenQuotes() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const key = ["hidden-quotes", user?.id];
  const { data } = useQuery({
    queryKey: key, enabled: Boolean(user),
    queryFn: async () => { const { data, error } = await supabase.from("hidden_quote_requests").select("quote_request_id").eq("worker_id", user!.id); if (error) throw error; return data.map(r => r.quote_request_id); },
  });
  const refresh = () => queryClient.invalidateQueries({ queryKey: key });
  return {
    hiddenIds: new Set(data ?? []),
    hide: async (requestId: string) => { if (!user) return false; const { error } = await supabase.from("hidden_quote_requests").insert({ worker_id: user.id, quote_request_id: requestId }); await refresh(); return !error; },
    restore: async (requestId?: string) => { if (!user) return false; const query = supabase.from("hidden_quote_requests").delete().eq("worker_id", user.id); const { error } = await (requestId ? query.eq("quote_request_id", requestId) : query); await refresh(); return !error; },
  };
}
