import { useState } from 'react';
import { Check, CheckCheck, Trash2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { timestamp } from '@/lib/disputes';
import { useNotifications } from '@/hooks/use-notifications';
import { useDirectUnread } from '@/hooks/use-direct-messages';
import { taskNotificationHref } from '@/lib/task-messages';

/** The notification rows, with Mark all read and Clear all always on show for clients and workers alike. With onOpenTask the task actions open the chat in place; otherwise onGoToTasks leads to the tasks page. */
export function NotificationsList({ onOpenTask, onGoToTasks, onNavigate }: { onOpenTask?: (taskId: string) => Promise<void> | void; onGoToTasks?: () => void; onNavigate?: () => void }) {
  const { accountNotifications, markAccountRead, foundingNotice, markFoundingRead, notifications, reminders, quoteNotifications, draftNotifications, markDraftRead, unread, failed, loading, markRead, markQuoteRead, markReminderRead, markAllRead, clearAll } = useNotifications();
  const { data: unreadMessages = 0 } = useDirectUnread();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const read = async (id: string) => setError(await markRead(id) ? '' : 'Notification could not be marked as read.');
  const all = async (action: () => Promise<boolean>, failure: string) => { setBusy(true); setError(await action() ? '' : failure); setBusy(false); };
  const count = accountNotifications.length + notifications.length + reminders.length + quoteNotifications.length + draftNotifications.length + (foundingNotice ? 1 : 0);
  return <div className="divide-y divide-border">
    <div className="flex flex-wrap justify-end gap-2 pb-3">
      <Button size="sm" variant="outline" disabled={busy || unread === 0} onClick={() => void all(markAllRead, 'Notifications could not be marked as read.')}><CheckCheck className="h-4 w-4" aria-hidden="true" />Mark all read</Button>
      <Button size="sm" variant="outline" disabled={busy || count === 0} onClick={() => void all(clearAll, 'Notifications could not be cleared.')}><Trash2 className="h-4 w-4" aria-hidden="true" />Clear all</Button>
    </div>
    {(failed || error) && <p role="alert" className="py-2 text-sm text-destructive">{error || 'Notifications could not be loaded.'}</p>}
    {foundingNotice && <article className="flex flex-wrap justify-between gap-3 py-4"><div className="min-w-0"><div className="break-words text-sm font-semibold">{foundingNotice.title}{!foundingNotice.read_at && <Badge variant="outline" className="ml-2">New</Badge>}</div><p className="mt-1 text-sm text-muted-foreground">{foundingNotice.body}</p><time className="mt-1 block text-xs text-muted-foreground" dateTime={foundingNotice.created_at}>{timestamp(foundingNotice.created_at)}</time></div><div className="flex items-center gap-2"><Button size="sm" variant="outline" asChild><Link to={foundingNotice.href} onClick={() => { void markFoundingRead(); onNavigate?.(); }}>View My Card</Link></Button>{!foundingNotice.read_at && <Button size="icon" variant="ghost" title="Mark as read" aria-label="Mark the Founding Member notice as read" onClick={() => void markFoundingRead()}><Check className="h-4 w-4" /></Button>}</div></article>}
    {reminders.map(r => <article key={r.id} className="flex flex-wrap justify-between gap-3 py-4"><div className="min-w-0"><div className="text-sm font-semibold">Payout verification{!r.read_at && <Badge variant="outline" className="ml-2">New</Badge>}</div><p className="mt-1 text-sm text-muted-foreground">{r.body}</p><time className="mt-1 block text-xs text-muted-foreground" dateTime={r.created_at}>{timestamp(r.created_at)}</time></div><div className="flex items-center gap-2"><Button size="sm" variant="outline" asChild><Link to="/payout-setup">Verify now</Link></Button>{!r.read_at && <Button size="icon" variant="ghost" title="Mark as read" aria-label="Mark payout verification reminder as read" onClick={() => void markReminderRead(r.id)}><Check className="h-4 w-4" /></Button>}</div></article>)}
    {quoteNotifications.map(n => <article key={n.id} className="flex flex-wrap justify-between gap-3 py-4">
      <div className="min-w-0"><div className="break-words text-sm font-semibold">{n.title}<Badge variant="secondary" className="ml-2">Quotation</Badge>{!n.read_at && <Badge variant="outline" className="ml-2">New</Badge>}</div><p className="mt-1 text-sm text-muted-foreground">{n.body}</p><time className="mt-1 block text-xs text-muted-foreground" dateTime={n.created_at}>{timestamp(n.created_at)}</time></div>
      <div className="flex items-center gap-2">
        <Button size="sm" variant="outline" asChild><Link to={`/quotes?request=${n.quote_request_id}&worker=${n.worker_id}`} onClick={onNavigate}>Open quotation</Link></Button>
        {!n.read_at && <Button size="icon" variant="ghost" title="Mark as read" aria-label={`Mark ${n.title} as read`} onClick={() => void markQuoteRead(n.id).then(ok => setError(ok ? '' : 'Notification could not be marked as read.'))}><Check className="h-4 w-4" /></Button>}
      </div>
    </article>)}
    {accountNotifications.map(n => <article key={n.id} className="flex flex-wrap justify-between gap-3 py-4">
      <div className="min-w-0"><div className="break-words text-sm font-semibold">{n.title}{!n.read_at && <Badge variant="outline" className="ml-2">New</Badge>}</div><p className="mt-1 break-words text-sm text-muted-foreground">{n.body}</p><time className="mt-1 block text-xs text-muted-foreground" dateTime={n.created_at}>{timestamp(n.created_at)}</time></div>
      <div className="flex items-center gap-2">
        <Button size="sm" variant="outline" asChild><Link to={/^\/[a-z0-9/_#?=&-]*$/i.test(n.link) ? n.link : "/dashboard"} onClick={() => { void markAccountRead(n.id); onNavigate?.(); }}>{n.link.startsWith("/wallet") ? "Open Wallet" : "Open project"}</Link></Button>
        {!n.read_at && <Button size="icon" variant="ghost" title="Mark as read" aria-label={`Mark ${n.title} as read`} onClick={() => void markAccountRead(n.id).then(ok => setError(ok ? '' : 'Notification could not be marked as read.'))}><Check className="h-4 w-4" /></Button>}
      </div>
    </article>)}
    {draftNotifications.map(n => <article key={n.id} className="flex flex-wrap justify-between gap-3 py-4"><div className="min-w-0"><div className="break-words text-sm font-semibold">{n.title}{!n.read_at && <Badge variant="outline" className="ml-2">New</Badge>}</div><p className="mt-1 text-sm text-muted-foreground">{n.body}</p><time className="mt-1 block text-xs text-muted-foreground" dateTime={n.created_at}>{timestamp(n.created_at)}</time></div><div className="flex items-center gap-2"><Button size="sm" variant="outline" asChild><Link to="/client-tools?tool=recurring" onClick={onNavigate}>Review Draft</Link></Button>{!n.read_at && <Button size="icon" variant="ghost" title="Mark as read" aria-label={`Mark ${n.title} as read`} onClick={() => void markDraftRead(n.id)}><Check className="h-4 w-4" /></Button>}</div></article>)}
    {unreadMessages > 0 && <article className="flex flex-wrap justify-between gap-3 py-4"><div className="min-w-0"><div className="text-sm font-semibold">New messages<Badge variant="outline" className="ml-2">New</Badge></div><p className="mt-1 text-sm text-muted-foreground">You have {unreadMessages} unread {unreadMessages === 1 ? 'message' : 'messages'} in Messages.</p></div><Button size="sm" variant="outline" asChild><Link to="/messages" onClick={onNavigate}>Open Messages</Link></Button></article>}
    {!loading && !failed && !unreadMessages && !accountNotifications.length && !notifications.length && !reminders.length && !quoteNotifications.length && !draftNotifications.length && !foundingNotice && <p className="py-4 text-sm text-muted-foreground">No notifications yet.</p>}
    {notifications.map(n => <article key={n.id} className="flex flex-wrap justify-between gap-3 py-4">
      <div className="min-w-0"><div className="break-words text-sm font-semibold">{n.title}{!n.read_at && <Badge variant="outline" className="ml-2">New</Badge>}</div><p className="mt-1 text-sm text-muted-foreground">{n.body}</p><time className="mt-1 block text-xs text-muted-foreground" dateTime={n.created_at}>{timestamp(n.created_at)}</time></div>
      <div className="flex items-center gap-2">
        {n.kind === 'new_message' && <Button size="sm" variant="outline" asChild><Link to={taskNotificationHref(n)} onClick={onNavigate}>Open task chat</Link></Button>}
        {n.kind.startsWith('revision_') && <Button size="sm" variant="outline" asChild><Link to={taskNotificationHref(n)} onClick={onNavigate}>Go to My Tasks</Link></Button>}
        {onOpenTask && ['premium_selected', 'direct_selected', 'worker_assigned', 'work_started'].includes(n.kind) && <Button size="sm" variant="outline" onClick={() => void onOpenTask(n.task_id)}>Open task chat</Button>}
        {onOpenTask && (n.kind.startsWith('deadline_') || n.kind.startsWith('milestone_') || n.kind.startsWith('reopen_') || n.kind === 'recording_added' || n.kind === 'dispute_opened') && <Button size="sm" variant="outline" onClick={() => void onOpenTask(n.task_id)}>Open task</Button>}
        {!onOpenTask && onGoToTasks && n.kind !== 'new_message' && !n.kind.startsWith('revision_') && <Button size="sm" variant="outline" onClick={onGoToTasks}>Go to tasks</Button>}
        {!n.read_at && <Button size="icon" variant="ghost" title="Mark as read" aria-label={`Mark ${n.title} as read`} onClick={() => void read(n.id)}><Check className="h-4 w-4" /></Button>}
      </div>
    </article>)}
  </div>;
}
