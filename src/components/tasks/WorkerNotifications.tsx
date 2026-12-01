import { useState } from 'react';
import { Bell, Check, RefreshCw } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { timestamp } from '@/lib/disputes';
import { useNotifications } from '@/hooks/use-notifications';

/** The notification rows. With onOpenTask the task actions open the chat in place; otherwise onGoToTasks leads to the tasks page. */
export function NotificationsList({ onOpenTask, onGoToTasks }: { onOpenTask?: (taskId: string) => Promise<void> | void; onGoToTasks?: () => void }) {
  const { notifications, reminders, failed, loading, markRead, markReminderRead } = useNotifications();
  const [error, setError] = useState('');
  const read = async (id: string) => setError(await markRead(id) ? '' : 'Notification could not be marked as read.');
  return <div className="divide-y divide-border">
    {(failed || error) && <p role="alert" className="py-2 text-sm text-destructive">{error || 'Notifications could not be loaded.'}</p>}
    {reminders.map(r => <article key={r.id} className="flex flex-wrap justify-between gap-3 py-4"><div className="min-w-0"><p className="text-sm font-semibold">Payout verification{!r.read_at && <Badge variant="outline" className="ml-2">New</Badge>}</p><p className="mt-1 text-sm text-muted-foreground">{r.body}</p><time className="mt-1 block text-xs text-muted-foreground" dateTime={r.created_at}>{timestamp(r.created_at)}</time></div><div className="flex items-center gap-2"><Button size="sm" variant="outline" asChild><Link to="/payout-setup">Verify now</Link></Button>{!r.read_at && <Button size="icon" variant="ghost" title="Mark as read" aria-label="Mark payout verification reminder as read" onClick={() => void markReminderRead(r.id)}><Check className="h-4 w-4" /></Button>}</div></article>)}
    {!loading && !failed && !notifications.length && !reminders.length && <p className="py-4 text-sm text-muted-foreground">No notifications yet.</p>}
    {notifications.map(n => <article key={n.id} className="flex flex-wrap justify-between gap-3 py-4">
      <div className="min-w-0"><p className="break-words text-sm font-semibold">{n.title}{!n.read_at && <Badge variant="outline" className="ml-2">New</Badge>}</p><p className="mt-1 text-sm text-muted-foreground">{n.body}</p><time className="mt-1 block text-xs text-muted-foreground" dateTime={n.created_at}>{timestamp(n.created_at)}</time></div>
      <div className="flex items-center gap-2">
        {onOpenTask && ['premium_selected', 'direct_selected', 'worker_assigned'].includes(n.kind) && <Button size="sm" variant="outline" onClick={() => void onOpenTask(n.task_id)}>Open task chat</Button>}
        {onOpenTask && n.kind.startsWith('deadline_') && <Button size="sm" variant="outline" onClick={() => void onOpenTask(n.task_id)}>Open task</Button>}
        {!onOpenTask && onGoToTasks && <Button size="sm" variant="outline" onClick={onGoToTasks}>Go to tasks</Button>}
        {!n.read_at && <Button size="icon" variant="ghost" title="Mark as read" aria-label={`Mark ${n.title} as read`} onClick={() => void read(n.id)}><Check className="h-4 w-4" /></Button>}
      </div>
    </article>)}
  </div>;
}

export function WorkerNotifications({ onOpenTask }: { onOpenTask: (taskId: string) => Promise<void> }) {
  const { unread, refresh } = useNotifications();
  const [open, setOpen] = useState(false);
  return <section className="mt-6 border-y border-border py-4">
    <div className="flex items-center justify-between gap-3"><Button variant="ghost" className="px-0" aria-expanded={open} onClick={() => setOpen(!open)}><Bell />Notifications{unread > 0 && <Badge>{unread}</Badge>}</Button><Button size="icon" variant="ghost" title="Refresh notifications" aria-label="Refresh notifications" onClick={() => void refresh()}><RefreshCw className="h-4 w-4" /></Button></div>
    {open && <div className="max-h-96 overflow-y-auto"><NotificationsList onOpenTask={onOpenTask} /></div>}
  </section>;
}
