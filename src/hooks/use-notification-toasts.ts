import { useEffect, useRef } from "react";
import { toast } from "@/hooks/use-toast";
import { freshNotifications, notificationHeadline, notificationKey, rememberAnnounced, unannounced } from "@/lib/notifications";
import { useNotifications } from "@/hooks/use-notifications";
import { useAuth } from "@/contexts/auth-context";

const read = (key: string): string[] => { try { const v = JSON.parse(localStorage.getItem(key) ?? "[]"); return Array.isArray(v) ? v : []; } catch { return []; } };
const write = (key: string, keys: string[]) => { try { localStorage.setItem(key, JSON.stringify(keys)); } catch { /* private mode: popups still work for this visit */ } };

/**
 * Pops up each notification as it arrives, and, when the app opens, the unread ones that arrived while the member was away.
 * Every popup is a row of the notification list, so it stays there after the popup closes. Mount once per screen.
 */
export function useNotificationToasts() {
  const { user } = useAuth();
  const { notifications, quoteNotifications, draftNotifications, accountNotifications, loading, failed } = useNotifications();
  const seen = useRef<Set<string> | null>(null);
  useEffect(() => {
    if (loading || failed || !user) return;
    const storeKey = `ffo-announced-${user.id}`;
    const all = [...draftNotifications, ...accountNotifications, ...quoteNotifications, ...notifications];
    const stored = read(storeKey);
    const fresh = seen.current === null ? unannounced(stored, all) : freshNotifications(seen.current, all).filter(n => !stored.includes(notificationKey(n)));
    for (const n of fresh.slice(0, 3)) {
      const headline = notificationHeadline("kind" in n ? (n as { kind?: string }).kind : null, n.title);
      toast({ title: headline, description: headline === n.title ? n.body : `${n.title}: ${n.body}` });
    }
    if (fresh.length > 3) toast({ title: `${fresh.length - 3} more new notifications`, description: "Open Notifications in the menu to read them all." });
    seen.current = new Set(all.map(notificationKey));
    write(storeKey, rememberAnnounced(stored, all.map(notificationKey)));
  }, [notifications, quoteNotifications, draftNotifications, accountNotifications, loading, failed, user]);
}
