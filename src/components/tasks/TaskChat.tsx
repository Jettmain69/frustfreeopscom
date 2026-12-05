import { useCallback, useEffect, useState } from 'react';
import { useLiveReload } from "@/hooks/use-live-updates";
import type { FormEvent } from 'react';
import { Send, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { supabase } from '@/integrations/supabase/client';
import type { Tables } from '@/integrations/supabase/types';
import { useAuth } from '@/contexts/auth-context';
import { timestamp } from '@/lib/disputes';

export function MessageThread({ messages }: { messages: Tables<'task_messages'>[] }) {
  return <div className="max-h-96 space-y-4 overflow-y-auto py-3" aria-label="Task messages">
    {!messages.length && <p className="text-sm text-muted-foreground">No messages exchanged.</p>}
    {messages.map(m => <article key={m.id} className="border-l-2 border-primary/40 pl-3 text-sm">
      <p className="flex flex-wrap gap-x-3 gap-y-1"><span className="font-semibold">{m.sender_name}</span><time className="text-xs text-muted-foreground" dateTime={m.created_at}>{timestamp(m.created_at)}</time></p>
      <p className="mt-1 break-words whitespace-pre-wrap">{m.body}</p>
      <p className="mt-1 break-all text-xs text-muted-foreground">Sender: {m.sender_id}</p>
    </article>)}
  </div>;
}

export function TaskChat({ taskId, canSend, negotiationId }: { taskId: string; canSend: boolean; negotiationId?: string }) {
  const { user } = useAuth();
  const [messages, setMessages] = useState<Tables<'task_messages'>[]>([]);
  const [body, setBody] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [warning, setWarning] = useState(false);
  const load = useCallback(async () => {
    const all: Tables<'task_messages'>[] = [];
    for (let offset = 0; ; offset += 500) {
      let query = supabase.from('task_messages').select('*').eq('task_id', taskId);
      if (negotiationId) query = query.eq('negotiation_id', negotiationId);
      const result = await query.order('created_at', { ascending: true }).order('id', { ascending: true }).range(offset, offset + 499);
      if (result.error) { setError('Messages could not be loaded. Try again.'); setLoading(false); return; }
      all.push(...result.data);
      if (result.data.length < 500) break;
    }
    setMessages(all); setError('');
    setLoading(false);
  }, [taskId, negotiationId]);
  useEffect(() => { void load(); const timer = window.setInterval(() => { if (document.visibilityState === 'visible') void load(); }, 10000); return () => window.clearInterval(timer); }, [load]);
  useLiveReload(() => void load());
  const send = async (event: FormEvent) => {
    event.preventDefault(); if (!body.trim() || !user || busy || !canSend) return;
    setBusy(true);
    const { data: sent, error: sendError } = negotiationId
      ? await supabase.rpc('send_negotiation_message', { _negotiation_id: negotiationId, _body: body })
      : await supabase.rpc('send_task_message', { _task_id: taskId, _body: body });
    if (sendError) setError('Message could not be sent. This conversation may now be closed.');
    else { setWarning(Boolean(sent?.contact_flagged)); setBody(''); await load(); }
    setBusy(false);
  };
  return <section className="min-w-0 space-y-3">
    <div className="flex items-center justify-between"><h3 className="font-semibold">Conversation</h3><Button size="icon" variant="ghost" aria-label="Refresh messages" title="Refresh messages" onClick={() => void load()}><RefreshCw className="h-4 w-4" /></Button></div>
    {loading ? <p role="status" className="text-sm text-muted-foreground">Loading messages…</p> : <MessageThread messages={messages} />}
    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    {warning && <p role="alert" className="rounded-md border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive">For your protection, keep all communication and payment on FrustFreeOps. Sharing contact info outside the platform violates our Terms.</p>}
    {canSend && <form onSubmit={send} className="space-y-2">
      <Label htmlFor={`message-${taskId}`}>Message</Label>
      <Textarea id={`message-${taskId}`} value={body} onChange={e => setBody(e.target.value)} maxLength={5000} required rows={3} />
      <Button type="submit" disabled={busy || !body.trim()}><Send className="h-4 w-4" />{busy ? 'Sending…' : 'Send message'}</Button>
    </form>}
  </section>;
}
