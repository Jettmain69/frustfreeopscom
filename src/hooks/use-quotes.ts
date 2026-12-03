import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/auth-context";
import { canUseQuotations, type QuoteRequest } from "@/lib/quotes";

export const quoteCenterKey = (userId?: string) => ["quote-center", userId];

/** Pro members only (others get no list). Quotation requests the member may see: their own, every open one, and any they have a conversation in. */
export function useQuoteCenter() {
  const { user, profile } = useAuth();
  return useQuery({
    queryKey: quoteCenterKey(user?.id), enabled: Boolean(user) && canUseQuotations(profile?.plan), refetchInterval: 60_000,
    queryFn: async () => { const { data, error } = await supabase.rpc("quote_center"); if (error) throw error; return (data ?? []) as unknown as QuoteRequest[]; },
  });
}
