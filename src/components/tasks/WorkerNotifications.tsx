import { useCallback, useEffect, useState } from 'react';
import { Bell, Check, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { useAuth } from '@/contexts/auth-context';
import { supabase } from '@/integrations/supabase/client';
import type { Tables } from '@/integrations/supabase/types';
import { timestamp } from '@/lib/disputes';
import { Link } from 'react-router-dom';

export function WorkerNotifications({ onOpenTask }: { onOpenTask: (taskId: string) => Promise<void> }) {
  const { user } = useAuth();
  const [notifications, setNotifications] = useState<Tables<'worker_notifications'>[]>([]);
  const [reminders, setReminders] = useState<Tables<'verification_reminders'>[]>([]);
  const [open, setOpen] = useState(false);
  const [error, setError] = useState('');
  const load = useCallback(async () => {
    if (!user) return;
    await Promise.all([supabase.rpc('sync_deadline_reminders'), supabase.rpc('sync_verification_reminder')]);
    const vr = await supabase.from('verification_reminders').select('*').eq('user_id', user.id).order('created_at', { ascending: false }).limit(30);
    setReminders(vr.data ?? []);
    const { data, error: e } = await supabase.from('worker_notifications').select('*').eq('worker_id', user.id).order('created_at', { ascending: false }).limit(100);
    if (e) setError('Notifications could not be loaded.');
    else { setNotifications(data ?? []); setError(''); }
  }, [user]);
  useEffect(() => { void load(); const timer = window.setInterval(() => { if (document.visibilityState === 'visible') void load(); }, 10000); return () => window.clearInterval(timer); }, [load]);
  const markRead = async (id: string) => {
    const { error: e } = await supabase.rpc('mark_worker_notification_read', { _notification_id: id });
    if (e) { setError('Notification could not be marked as read.'); return; }
    await load();
  };
  const markReminderRead = async (id: string) => { await supabase.rpc('mark_verification_reminder_read', { _id: id }); await load(); };
  const unread = notifications.filter(n => !n.read_at).length + reminders.filter(r => !r.read_at).length;
  return <section className="mt-6 border-y border-border py-4">
    <div className="flex items-center justify-between gap-3"><Button variant="ghost" className="px-0" aria-expanded={open} onClick={() => setOpen(!open)}><Bell />Notifications{unread > 0 && <Badge>{unread}</Badge>}</Button><Button size="icon" variant="ghost" title="Refresh notifications" aria-label="Refresh notifications" onClick={() => void load()}><RefreshCw className="h-4 w-4" /></Button></div>
    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    {open && <div className="max-h-96 divide-y divide-border overflow-y-auto">{reminders.map(r => <article key={r.id} className="flex flex-wrap justify-between gap-3 py-4"><div className="min-w-0"><p className="text-sm font-semibold">Payout verification{!r.read_at && <Badge variant="outline" className="ml-2">New</Badge>}</p><p className="mt-1 text-sm text-muted-foreground">{r.body}</p><time className="mt-1 block text-xs text-muted-foreground" dateTime={r.created_at}>{timestamp(r.created_at)}</time></div><div className="flex items-center gap-2"><Button size="sm" variant="outline" asChild><Link to="/payout-setup">Verify now</Link></Button>{!r.read_at && <Button size="icon" variant="ghost" title="Mark as read" aria-label="Mark payout verification reminder as read" onClick={() => void markReminderRead(r.id)}><Check className="h-4 w-4" /></Button>}</div></article>)}{!notifications.length && !reminders.length && <p className="py-4 text-sm text-muted-foreground">No notifications yet.</p>}{notifications.map(n => <article key={n.id} className="flex flex-wrap justify-between gap-3 py-4">
      <div className="min-w-0"><p className="break-words text-sm font-semibold">{n.title}{!n.read_at && <Badge variant="outline" className="ml-2">New</Badge>}</p><p className="mt-1 text-sm text-muted-foreground">{n.body}</p><time className="mt-1 block text-xs text-muted-foreground" dateTime={n.created_at}>{timestamp(n.created_at)}</time></div>
      <div className="flex items-center gap-2">{['premium_selected', 'direct_selected'].includes(n.kind) && <Button size="sm" variant="outline" onClick={() => void onOpenTask(n.task_id)}>Open task chat</Button>}{n.kind.startsWith('deadline_') && <Button size="sm" variant="outline" onClick={() => void onOpenTask(n.task_id)}>Open task</Button>}{!n.read_at && <Button size="icon" variant="ghost" title="Mark as read" aria-label={`Mark ${n.title} as read`} onClick={() => void markRead(n.id)}><Check className="h-4 w-4" /></Button>}</div>
    </article>)}</div>}
  </section>;
}