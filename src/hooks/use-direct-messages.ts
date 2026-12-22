import { APP_WIDE_REFRESH_MS } from "@/lib/refresh";
import { useEffect, useRef } from "react";
import { useQuery } from "@tanstack/react-query";
import { useLocation } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/auth-context";
import { toast } from "@/hooks/use-toast";

export const directUnreadKey = (userId?: string) => ["direct-unread", userId];

/** Unread team messages for a member, or unread member messages for the team. One shared, polled count. */
export function useDirectUnread() {
  const { user } = useAuth();
  return useQuery({
    queryKey: directUnreadKey(user?.id),
    enabled: Boolean(user),
    refetchInterval: APP_WIDE_REFRESH_MS,
    queryFn: async () => { const { data, error } = await supabase.rpc("direct_message_unread"); if (error) throw error; return data ?? 0; },
  });
}

/** Pops a notice when a new private message arrives while the member is on another screen. Mounted once in AppHeader. */
export function useDirectMessageAlerts() {
  const { teamRole } = useAuth();
  const { data } = useDirectUnread();
  const { pathname } = useLocation();
  const last = useRef<number | null>(null);
  useEffect(() => {
    if (data === undefined) return;
    if (last.current !== null && data > last.current && pathname !== "/messages") {
      void supabase.rpc("my_alert_flags").then(({data:flags})=>{
      if ((flags as {messages:boolean}|null)?.messages)
      toast({ title: teamRole ? "New message from a member" : "New message from the FrustFreeOps team", description: "Open Messages in the menu to read it." });
      });
    }
    last.current = data;
  }, [data, pathname, teamRole]);
}
