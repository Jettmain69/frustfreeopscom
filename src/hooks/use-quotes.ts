import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/auth-context";
import type { QuoteRequest } from "@/lib/quotes";

export const quoteCenterKey = (userId?: string) => ["quote-center", userId];

/** Quotation requests the member may see: their own, every open one, and any they have a conversation in. */
export function useQuoteCenter() {
  const { user } = useAuth();
  return useQuery({
    queryKey: quoteCenterKey(user?.id), enabled: Boolean(user), refetchInterval: 60_000,
    queryFn: async () => { const { data, error } = await supabase.rpc("quote_center"); if (error) throw error; return (data ?? []) as unknown as QuoteRequest[]; },
  });
}
