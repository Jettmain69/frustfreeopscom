import { useEffect, useRef } from "react";
import { toast } from "@/hooks/use-toast";
import { freshNotifications, notificationKey } from "@/lib/notifications";
import { useNotifications } from "@/hooks/use-notifications";

/** Pops up each notification that arrives while the app is open, such as a worker's interest or a client's acceptance. Mount once per screen. */
export function useNotificationToasts() {
  const { notifications, quoteNotifications, loading, failed } = useNotifications();
  const seen = useRef<Set<string> | null>(null);
  useEffect(() => {
    if (loading || failed) return;
    const all = [...quoteNotifications, ...notifications];
    for (const n of freshNotifications(seen.current, all).slice(0, 3)) toast({ title: n.title, description: n.body });
    seen.current = new Set(all.map(notificationKey));
  }, [notifications, quoteNotifications, loading, failed]);
}
