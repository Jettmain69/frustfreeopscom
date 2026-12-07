import { useEffect, useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/auth-context";

export type SuggestionKind = "task_search" | "worker_search" | "skill" | "task_tag";

const useDebounced = <T,>(value: T, ms: number) => {
  const [settled, setSettled] = useState(value);
  useEffect(() => { const timer = setTimeout(() => setSettled(value), ms); return () => clearTimeout(timer); }, [value, ms]);
  return settled;
};

/**
 * AI keyword suggestions for a search or tag box, following what the member types.
 * `context` is background (their skills, the task being posted); `exclude` are values already chosen.
 * `failed` is true when the AI could not answer or nobody is signed in, so the caller can show its own list.
 */
export function useAiSuggestions(kind: SuggestionKind, query: string, { context = "", exclude = [] as string[] } = {}) {
  const { user } = useAuth();
  const typed = useDebounced(query.trim().slice(0, 80), 500);
  const background = useDebounced(context.trim().slice(0, 600), 1200);
  const enabled = Boolean(user) && (typed.length >= 2 || background.length >= 3);
  const result = useQuery({
    queryKey: ["ai-suggestions", kind, typed.toLowerCase(), background],
    enabled,
    staleTime: Infinity,
    gcTime: 30 * 60_000,
    retry: false,
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const { data, error } = await supabase.functions.invoke<{ suggestions?: string[] }>("keyword-suggestions", { body: { kind, query: typed, context: background, exclude: exclude.slice(0, 30).map(s => s.slice(0, 60)) } });
      if (error) throw error;
      return data?.suggestions ?? [];
    },
  });
  const taken = new Set(exclude.map(s => s.toLowerCase()));
  return {
    suggestions: enabled ? (result.data ?? []).filter(s => !taken.has(s.toLowerCase())) : [],
    loading: enabled && result.isFetching,
    failed: !user || result.isError,
  };
}
