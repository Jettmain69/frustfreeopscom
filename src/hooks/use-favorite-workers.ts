import { useMemo } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/auth-context";
import { toast } from "@/hooks/use-toast";

/** A Pro client's saved workers. Reads the client's own rows; saving and removing go through set_favorite_worker, which checks both roles. */
export function useFavoriteWorkers() {
  const { user, role, profile } = useAuth();
  const queryClient = useQueryClient();
  const key = ["favorite-workers", user?.id];
  // Favourites are part of Client Pro (owner, 13 Dec 2026); set_favorite_worker enforces the same rule.
  const enabled = Boolean(user) && role === "client" && profile?.plan === "pro";
  const query = useQuery({
    queryKey: key, enabled,
    queryFn: async () => { const { data, error } = await supabase.from("favorite_workers").select("worker_id, created_at").eq("client_id", user!.id).order("created_at", { ascending: false }); if (error) throw error; return data; },
  });
  const ids = useMemo(() => new Set((query.data ?? []).map(row => row.worker_id)), [query.data]);
  const mutation = useMutation({
    mutationFn: async ({ workerId, favorite }: { workerId: string; favorite: boolean; name?: string }) => { const { error } = await supabase.rpc("set_favorite_worker", { _worker_id: workerId, _favorite: favorite }); if (error) throw error; },
    onSuccess: (_, { favorite, name }) => toast({ title: favorite ? "Saved to Favourites" : "Removed from Favourites", description: name ? (favorite ? `${name} is now in your Favourites.` : `${name} is no longer in your Favourites.`) : undefined }),
    onError: (e: Error) => toast({ variant: "destructive", title: "Favourites could not be updated", description: e.message }),
    onSettled: () => queryClient.invalidateQueries({ queryKey: key }),
  });
  return { enabled, userId: user?.id, ids, order: (query.data ?? []).map(row => row.worker_id), loading: enabled && query.isLoading, failed: query.isError, busyId: mutation.isPending ? mutation.variables?.workerId : null, setFavorite: (workerId: string, favorite: boolean, name?: string) => mutation.mutate({ workerId, favorite, name }) };
}
