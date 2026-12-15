import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/contexts/auth-context';
import { supabase } from '@/integrations/supabase/client';
import { APP_WIDE_REFRESH_MS } from '@/lib/refresh';
import { taskUnreadCount, type TaskUnread } from '@/lib/task-messages';

/** Private receipts count incoming messages, not the deduplicated notification rows. */
export function useTaskMessageUnread() {
  const { user } = useAuth();
  const query = useQuery({
    queryKey: ['task-message-unread', user?.id],
    enabled: Boolean(user),
    staleTime: 5_000,
    refetchInterval: APP_WIDE_REFRESH_MS,
    queryFn: async () => {
      const rows: TaskUnread[] = [];
      for (let offset = 0; ; ) {
        const { data, error } = await supabase.rpc('task_message_unread').order('task_id').order('negotiation_id').range(offset, offset + 499);
        if (error) throw error;
        if (!data?.length) break;
        rows.push(...data);
        offset += data.length;
      }
      return rows;
    },
  });
  return { ...query, count: (taskId: string, negotiationId?: string) => taskUnreadCount(query.data ?? [], taskId, negotiationId) };
}