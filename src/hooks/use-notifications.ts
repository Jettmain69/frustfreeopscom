import { APP_WIDE_REFRESH_MS, reminderSyncDue } from "@/lib/refresh";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/auth-context";
import { useFoundingStatus } from "@/hooks/use-community-stats";
import { MEMBERSHIP_PATH } from "@/lib/founding";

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
      const [flags, reminders, notifications, quotes, drafts] = await Promise.all([
        supabase.rpc("my_alert_flags"),
        supabase.from("verification_reminders").select("*").eq("user_id", user!.id).is("cleared_at", null).order("created_at", { ascending: false }).limit(30),
        supabase.from("worker_notifications").select("*").eq("worker_id", user!.id).is("cleared_at", null).order("created_at", { ascending: false }).limit(100),
        supabase.from("quote_notifications").select("*").eq("user_id", user!.id).is("cleared_at", null).order("created_at", { ascending: false }).limit(50),
        role === 'client' ? supabase.from('client_task_drafts').select('id,configuration,read_at,created_at').eq('client_id', user!.id).is('cleared_at', null).order('created_at', { ascending: false }).limit(50) : Promise.resolve({ data: [], error: null }),
      ]);
      if (notifications.error) throw notifications.error;
      if (drafts.error) throw drafts.error;
      return { notifications: notifications.data ?? [], reminders: reminders.data ?? [], quoteNotifications: quotes.data ?? [], draftNotifications: ((flags.data as {projects:boolean}|null)?.projects ? drafts.data ?? [] : []).map(d => ({ id: d.id, created_at: d.created_at, read_at: d.read_at, title: String((d.configuration as Record<string, unknown>).title ?? 'Recurring task'), body: 'Your recurring task draft is ready for review.', kind: 'recurring_draft' })) };
    },
  });
  // "Your card is ready": one notice per membership, kept on the membership itself so it can never be sent twice.
  const founding = useFoundingStatus(user?.id);
  const f = founding.data;
  const foundingNotice = f?.member && f.code && f.awarded_at && !f.notice_cleared ? { id: `founding-${f.code}`, title: "Your Founding Member card is ready.", body: `You are ${f.code}, one of the first 1,000 members of FrustFreeOps.`, created_at: f.awarded_at, read_at: f.notice_read ? f.awarded_at : null, href: MEMBERSHIP_PATH } : null;
  const markFounding = async (what: "read" | "cleared") => { if (!foundingNotice) return true; const { error } = await supabase.rpc("mark_founding_seen", { _what: what }); await founding.refetch(); return !error; };
  const notifications = query.data?.notifications ?? [];
  const reminders = query.data?.reminders ?? [];
  const quoteNotifications = query.data?.quoteNotifications ?? [];
  const draftNotifications = query.data?.draftNotifications ?? [];
  const markDraftRead = async (id: string) => { const { error } = await supabase.rpc('mark_client_draft_notifications', { _id: id, _clear: false }); await refresh(); return !error; };
  const refresh = () => queryClient.invalidateQueries({ queryKey: key });
  const markRead = async (id: string) => { const { error } = await supabase.rpc("mark_worker_notification_read", { _notification_id: id }); await refresh(); return !error; };
  const markQuoteRead = async (id: string) => { const { error } = await supabase.rpc("mark_quote_notification_read", { _id: id }); await refresh(); return !error; };
  const markReminderRead = async (id: string) => { await supabase.rpc("mark_verification_reminder_read", { _id: id }); await refresh(); };
  const markAllRead = async () => { const [existing, drafts] = await Promise.all([supabase.rpc("mark_all_worker_notifications_read"), role === 'client' ? supabase.rpc('mark_client_draft_notifications', { _clear: false }) : Promise.resolve({ error: null })]); const error = existing.error ?? drafts.error; const founder = foundingNotice?.read_at ? true : await markFounding("read"); await refresh(); return !error && founder; };
  const clearAll = async () => { const [existing, drafts] = await Promise.all([supabase.rpc("clear_all_worker_notifications"), role === 'client' ? supabase.rpc('mark_client_draft_notifications', { _clear: true }) : Promise.resolve({ error: null })]); const error = existing.error ?? drafts.error; const founder = await markFounding("cleared"); await refresh(); return !error && founder; };
  const unread = notifications.filter(n => !n.read_at).length + reminders.filter(r => !r.read_at).length + quoteNotifications.filter(n => !n.read_at).length + draftNotifications.filter(n => !n.read_at).length + (foundingNotice && !foundingNotice.read_at ? 1 : 0);
  return { foundingNotice, markFoundingRead: () => markFounding("read"), notifications, reminders, quoteNotifications, draftNotifications, markDraftRead, markQuoteRead, unread, failed: query.isError, loading: query.isLoading, refresh, markRead, markReminderRead, markAllRead, clearAll };
}
