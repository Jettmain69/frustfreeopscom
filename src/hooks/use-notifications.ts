import { APP_WIDE_REFRESH_MS, reminderSyncDue } from "@/lib/refresh";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/auth-context";

/** When this device last regenerated each member's time-based reminders. */
const lastReminderSync = new Map<string, number>();

/** One shared, polled notification feed for the sidebar badge, the slide-out panel and the dashboard list. */
export function useNotifications() {
  const { user, role } = useAuth();
  const queryClient = useQueryClient();
  const key = ["notifications", user?.id, role];
  const query = useQuery({
    queryKey: key,
    enabled: Boolean(user),
    staleTime: 5_000,
    refetchInterval: APP_WIDE_REFRESH_MS,
    queryFn: async () => {
      // Reminders depend on the clock, not on a change, so they are regenerated on a slow timer rather than on every read.
      const now = Date.now();
      if (reminderSyncDue(lastReminderSync.get(user!.id), now)) {
        lastReminderSync.set(user!.id, now);
        await Promise.all([supabase.rpc("sync_deadline_reminders"), supabase.rpc("sync_phase_reminders"), supabase.rpc("sync_verification_reminder")]);
      }
      const [reminders, notifications, quotes, drafts] = await Promise.all([
        supabase.from("verification_reminders").select("*").eq("user_id", user!.id).is("cleared_at", null).order("created_at", { ascending: false }).limit(30),
        supabase.from("worker_notifications").select("*").eq("worker_id", user!.id).is("cleared_at", null).order("created_at", { ascending: false }).limit(100),
        supabase.from("quote_notifications").select("*").eq("user_id", user!.id).is("cleared_at", null).order("created_at", { ascending: false }).limit(50),
        role === 'client' ? supabase.from('client_task_drafts').select('id,configuration,read_at,created_at').eq('client_id', user!.id).is('cleared_at', null).order('created_at', { ascending: false }).limit(50) : Promise.resolve({ data: [], error: null }),
      ]);
      if (notifications.error) throw notifications.error;
      if (drafts.error) throw drafts.error;
      return { notifications: notifications.data ?? [], reminders: reminders.data ?? [], quoteNotifications: quotes.data ?? [], draftNotifications: (drafts.data ?? []).map(d => ({ id: d.id, created_at: d.created_at, read_at: d.read_at, title: String((d.configuration as Record<string, unknown>).title ?? 'Recurring task'), body: 'Your recurring task draft is ready for review.', kind: 'recurring_draft' })) };
    },
  });
  const notifications = query.data?.notifications ?? [];
  const reminders = query.data?.reminders ?? [];
  const quoteNotifications = query.data?.quoteNotifications ?? [];
  const draftNotifications = query.data?.draftNotifications ?? [];
  const markDraftRead = async (id: string) => { const { error } = await supabase.rpc('mark_client_draft_notifications', { _id: id, _clear: false }); await refresh(); return !error; };
  const refresh = () => queryClient.invalidateQueries({ queryKey: key });
  const markRead = async (id: string) => { const { error } = await supabase.rpc("mark_worker_notification_read", { _notification_id: id }); await refresh(); return !error; };
  const markQuoteRead = async (id: string) => { const { error } = await supabase.rpc("mark_quote_notification_read", { _id: id }); await refresh(); return !error; };
  const markReminderRead = async (id: string) => { await supabase.rpc("mark_verification_reminder_read", { _id: id }); await refresh(); };
  const markAllRead = async () => { const [existing, drafts] = await Promise.all([supabase.rpc("mark_all_worker_notifications_read"), role === 'client' ? supabase.rpc('mark_client_draft_notifications', { _clear: false }) : Promise.resolve({ error: null })]); const error = existing.error ?? drafts.error; await refresh(); return !error; };
  const clearAll = async () => { const [existing, drafts] = await Promise.all([supabase.rpc("clear_all_worker_notifications"), role === 'client' ? supabase.rpc('mark_client_draft_notifications', { _clear: true }) : Promise.resolve({ error: null })]); const error = existing.error ?? drafts.error; await refresh(); return !error; };
  const unread = notifications.filter(n => !n.read_at).length + reminders.filter(r => !r.read_at).length + quoteNotifications.filter(n => !n.read_at).length + draftNotifications.filter(n => !n.read_at).length;
  return { notifications, reminders, quoteNotifications, draftNotifications, markDraftRead, markQuoteRead, unread, failed: query.isError, loading: query.isLoading, refresh, markRead, markReminderRead, markAllRead, clearAll };
}
