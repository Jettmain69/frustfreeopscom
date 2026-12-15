import { FALLBACK_REFRESH_MS } from "@/lib/refresh";
import { useCallback, useEffect, useRef, useState } from 'react';
import { useLiveReload } from "@/hooks/use-live-updates";
import type { FormEvent } from 'react';
import { Send, RefreshCw, Paperclip, FileText, X } from 'lucide-react';
import { openTaskFile, uploadTaskFile, uploadTooBig, UPLOAD_TOO_BIG, UPLOAD_LIMIT_LABEL } from '@/lib/task-files';
import { toast } from '@/hooks/use-toast';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { supabase } from '@/integrations/supabase/client';
import type { Tables } from '@/integrations/supabase/types';
import { useAuth } from '@/contexts/auth-context';
import { timestamp } from '@/lib/disputes';
import { useQueryClient } from '@tanstack/react-query';

export function MessageThread({ messages }: { messages: Tables<'task_messages'>[] }) {
  return <div className="max-h-96 space-y-4 overflow-y-auto py-3" aria-label="Task messages">
    {!messages.length && <p className="text-sm text-muted-foreground">No messages exchanged.</p>}
    {messages.map(m => <article key={m.id} className="border-l-2 border-primary/40 pl-3 text-sm">
      <p className="flex flex-wrap gap-x-3 gap-y-1"><span className="font-semibold">{m.sender_name}</span><time className="text-xs text-muted-foreground" dateTime={m.created_at}>{timestamp(m.created_at)}</time></p>
      <p className="mt-1 break-words whitespace-pre-wrap">{m.body}</p>
      {m.attachment_path && <Button type="button" variant="outline" size="sm" className="mt-2 max-w-full" onClick={() => void openTaskFile(m.attachment_path!).then(ok => { if (!ok) toast({ variant: 'destructive', title: 'File could not be opened' }); })}><FileText className="h-4 w-4 shrink-0" aria-hidden="true" /><span className="truncate">{m.attachment_name || 'Open file'}</span></Button>}
      <p className="mt-1 break-all text-xs text-muted-foreground">Sender: {m.sender_id}</p>
    </article>)}
  </div>;
}

/** `canAttach` adds file sharing; it is for the client and the assigned worker of a started task (storage rules check the same). */
export function TaskChat({ taskId, canSend, negotiationId, canAttach = false }: { taskId: string; canSend: boolean; negotiationId?: string; canAttach?: boolean }) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [messages, setMessages] = useState<Tables<'task_messages'>[]>([]);
  const [body, setBody] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [warning, setWarning] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const visibleThread = useRef(false);
  const generation = useRef(0);
  const marked = useRef(new Set<string>());
  const load = useCallback(async () => {
    const current = generation.current;
    const all: Tables<'task_messages'>[] = [];
    for (let offset = 0; ; offset += 500) {
      let query = supabase.from('task_messages').select('*').eq('task_id', taskId);
      if (negotiationId) query = query.eq('negotiation_id', negotiationId);
      const result = await query.order('created_at', { ascending: true }).order('id', { ascending: true }).range(offset, offset + 499);
      if (result.error) { setError('Messages could not be loaded. Try again.'); setLoading(false); return; }
      all.push(...result.data);
      if (result.data.length < 500) break;
    }
    if (!visibleThread.current || current !== generation.current) return;
    setMessages(all); setError('');
    setLoading(false);
    // Mark only messages fetched by this visible conversation. A later arrival stays unread.
    if (user && document.visibilityState === 'visible') {
      const incoming = all.filter(m => m.sender_id !== user.id && !marked.current.has(m.id)).map(m => m.id);
      for (let offset = 0; offset < incoming.length; offset += 500) {
        if (!visibleThread.current || current !== generation.current || document.visibilityState !== 'visible') return;
        const { error: readError } = await supabase.rpc('mark_task_messages_read', { _message_ids: incoming.slice(offset, offset + 500) });
        if (readError) { setError('Messages loaded, but their unread count could not be updated. Try refreshing messages.'); return; }
        incoming.slice(offset, offset + 500).forEach(id => marked.current.add(id));
      }
      if (incoming.length) await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['task-message-unread', user.id] }),
        queryClient.invalidateQueries({ queryKey: ['notifications', user.id] }),
      ]);
    }
  }, [taskId, negotiationId, user, queryClient]);
  useEffect(() => {
    const activeGeneration = generation.current + 1;
    generation.current = activeGeneration;
    visibleThread.current = true;
    marked.current.clear();
    void load();
    const timer = window.setInterval(() => { if (document.visibilityState === 'visible') void load(); }, FALLBACK_REFRESH_MS);
    return () => { generation.current = activeGeneration + 1; visibleThread.current = false; window.clearInterval(timer); };
  }, [load]);
  useLiveReload(() => void load());
  const send = async (event: FormEvent) => {
    event.preventDefault(); if ((!body.trim() && !file) || !user || busy || !canSend) return;
    setBusy(true);
    if (file) {
      if (uploadTooBig(file.size)) { setError(UPLOAD_TOO_BIG); setBusy(false); return; }
      const uploaded = await uploadTaskFile(taskId, 'chat', file);
      if ('error' in uploaded) { setError(uploaded.error); setBusy(false); return; }
      const { data: sent, error: sendError } = await supabase.rpc('send_task_attachment', { _task_id: taskId, _path: uploaded.path, _name: file.name, _body: body.trim() || undefined });
      if (sendError) setError('The file could not be shared. This conversation may now be closed.');
      else { setWarning(Boolean(sent?.contact_flagged)); setBody(''); setFile(null); await load(); }
      setBusy(false);
      return;
    }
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
      <Textarea id={`message-${taskId}`} value={body} onChange={e => setBody(e.target.value)} maxLength={5000} required={!file} rows={3} />
      {file && <p className="flex items-center gap-2 text-sm"><FileText className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" /><span className="min-w-0 truncate">{file.name}</span><Button type="button" size="icon" variant="ghost" className="h-7 w-7 shrink-0" aria-label="Remove file" onClick={() => setFile(null)}><X className="h-4 w-4" /></Button></p>}
      <div className="flex flex-wrap items-center gap-2">
        <Button type="submit" disabled={busy || (!body.trim() && !file)}><Send className="h-4 w-4" />{busy ? (file ? 'Uploading…' : 'Sending…') : file ? 'Send file' : 'Send message'}</Button>
        {canAttach && !negotiationId && <>
          <input id={`attach-${taskId}`} type="file" className="sr-only" onChange={e => { setFile(e.target.files?.[0] ?? null); e.target.value = ''; }} />
          <Button type="button" variant="outline" disabled={busy} asChild><label htmlFor={`attach-${taskId}`} className="cursor-pointer"><Paperclip className="h-4 w-4" aria-hidden="true" />Attach file</label></Button>
          <span className="text-xs text-muted-foreground">Any file type, up to {UPLOAD_LIMIT_LABEL}.</span>
        </>}
      </div>
    </form>}
  </section>;
}
