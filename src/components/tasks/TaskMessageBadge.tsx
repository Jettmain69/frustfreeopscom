import { Badge } from '@/components/ui/badge';
import { useTaskMessageUnread } from '@/hooks/use-task-message-unread';

export function TaskMessageBadge({ taskId, negotiationId }: { taskId: string; negotiationId?: string }) {
  const { count } = useTaskMessageUnread();
  const unread = count(taskId, negotiationId);
  return unread > 0 ? <Badge className="ml-1 tabular-nums" aria-label={`${unread} unread ${unread === 1 ? 'message' : 'messages'}`}>{unread}</Badge> : null;
}