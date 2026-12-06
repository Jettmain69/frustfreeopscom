import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/auth-context";

/** One shared, polled notification feed for the sidebar badge, the slide-out panel and the dashboard list. */
export function useNotifications() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const key = ["notifications", user?.id];
  const query = useQuery({
    queryKey: key,
    enabled: Boolean(user),
    staleTime: 5_000,
    refetchInterval: 15_000,
    queryFn: async () => {
      await Promise.all([supabase.rpc("sync_deadline_reminders"), supabase.rpc("sync_phase_reminders"), supabase.rpc("sync_verification_reminder")]);
      const [reminders, notifications, quotes] = await Promise.all([
        supabase.from("verification_reminders").select("*").eq("user_id", user!.id).is("cleared_at", null).order("created_at", { ascending: false }).limit(30),
        supabase.from("worker_notifications").select("*").eq("worker_id", user!.id).is("cleared_at", null).order("created_at", { ascending: false }).limit(100),
        supabase.from("quote_notifications").select("*").eq("user_id", user!.id).is("cleared_at", null).order("created_at", { ascending: false }).limit(50),
      ]);
      if (notifications.error) throw notifications.error;
      return { notifications: notifications.data ?? [], reminders: reminders.data ?? [], quoteNotifications: quotes.data ?? [] };
    },
  });
  const notifications = query.data?.notifications ?? [];
  const reminders = query.data?.reminders ?? [];
  const quoteNotifications = query.data?.quoteNotifications ?? [];
  const refresh = () => queryClient.invalidateQueries({ queryKey: key });
  const markRead = async (id: string) => { const { error } = await supabase.rpc("mark_worker_notification_read", { _notification_id: id }); await refresh(); return !error; };
  const markQuoteRead = async (id: string) => { const { error } = await supabase.rpc("mark_quote_notification_read", { _id: id }); await refresh(); return !error; };
  const markReminderRead = async (id: string) => { await supabase.rpc("mark_verification_reminder_read", { _id: id }); await refresh(); };
  const markAllRead = async () => { const { error } = await supabase.rpc("mark_all_worker_notifications_read"); await refresh(); return !error; };
  const clearAll = async () => { const { error } = await supabase.rpc("clear_all_worker_notifications"); await refresh(); return !error; };
  const unread = notifications.filter(n => !n.read_at).length + reminders.filter(r => !r.read_at).length + quoteNotifications.filter(n => !n.read_at).length;
  return { notifications, reminders, quoteNotifications, markQuoteRead, unread, failed: query.isError, loading: query.isLoading, refresh, markRead, markReminderRead, markAllRead, clearAll };
}
