import { useCallback, useEffect, useState } from 'react';
import { LoaderCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';
import { Label } from '@/components/ui/label';
import { supabase } from '@/integrations/supabase/client';
import { toast } from '@/hooks/use-toast';
import type { Tables } from '@/integrations/supabase/types';

type QueueItem = { worker_id: string; name: string; email: string; last_submitted_at: string;
  submissions: { id: string; task_title: string; response_text: string; response_url: string | null; submitted_at: string }[];
  last_review: { decision: string; comment: string | null; created_at: string } | null };
type QTask = Tables<'qualification_tasks'>;

function SampleTaskEditor() {
  const [tasks, setTasks] = useState<QTask[]>([]);
  const load = useCallback(async () => { const { data } = await supabase.from('qualification_tasks').select('*').order('position'); setTasks(data ?? []); }, []);
  useEffect(() => { void load(); }, [load]);
  const save = async (t: Partial<QTask>) => {
    const { error } = await supabase.rpc('admin_save_qualification_task', { _id: t.id ?? null, _title: t.title ?? '', _instructions: t.instructions ?? '', _position: t.position ?? tasks.length + 1, _active: t.active ?? true });
    if (error) toast({ title: 'Could not save', description: error.message, variant: 'destructive' }); else { toast({ title: 'Sample task saved' }); await load(); }
  };
  const edit = (id: string, patch: Partial<QTask>) => setTasks(p => p.map(t => t.id === id ? { ...t, ...patch } : t));
  return (
    <details className="mt-8 rounded-md border border-border p-4">
      <summary className="cursor-pointer font-semibold">Edit sample tasks</summary>
      <div className="mt-4 space-y-4">
        {tasks.map(t => (
          <div key={t.id} className="space-y-2 border-b border-border pb-4">
            <Input aria-label="Title" value={t.title} onChange={e => edit(t.id, { title: e.target.value })} />
            <Textarea aria-label="Instructions" value={t.instructions} onChange={e => edit(t.id, { instructions: e.target.value })} />
            <div className="flex items-center gap-3"><Switch id={`active-${t.id}`} checked={t.active} onCheckedChange={v => edit(t.id, { active: v })} /><Label htmlFor={`active-${t.id}`}>Shown to workers</Label>
              <Button size="sm" className="ml-auto" onClick={() => void save(t)}>Save</Button></div>
          </div>
        ))}
        <Button variant="outline" size="sm" onClick={() => void save({ title: 'New sample task', instructions: 'Describe what the worker should do.' })}>Add sample task</Button>
      </div>
    </details>
  );
}

export function QualificationReview() {
  const [items, setItems] = useState<QueueItem[] | null>(null);
  const [comments, setComments] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const load = useCallback(async () => { const { data, error } = await supabase.rpc('admin_qualification_queue'); if (!error) setItems((data as unknown as QueueItem[]) ?? []); }, []);
  useEffect(() => { void load(); }, [load]);
  const decide = async (id: string, qualified: boolean) => {
    setBusy(id);
    const { error } = await supabase.rpc('admin_review_qualification', { _worker_id: id, _qualified: qualified, _comment: comments[id] ?? '' });
    setBusy(null);
    if (error) { toast({ title: 'Could not save decision', description: error.message, variant: 'destructive' }); return; }
    toast({ title: qualified ? 'Worker qualified' : 'Feedback sent' }); setComments(p => ({ ...p, [id]: '' })); await load();
  };
  return (
    <section className="pt-5">
      <h2 className="text-xl font-semibold">Qualification Review ({items?.length ?? '—'})</h2>
      {!items ? <LoaderCircle className="mt-4 animate-spin" aria-label="Loading" /> : items.length === 0 ? <p className="mt-4 text-sm text-muted-foreground">No qualification work waiting for review.</p> : (
        <div className="mt-4 space-y-5">
          {items.map(w => (
            <article key={w.worker_id} className="rounded-md border border-border p-4">
              <p className="font-medium">{w.name} <span className="text-sm font-normal text-muted-foreground">{w.email}</span></p>
              {w.last_review?.decision === 'needs_improvement' && <p className="mt-1 text-xs text-muted-foreground">Previously marked Needs Improvement: {w.last_review.comment}</p>}
              <div className="mt-3 space-y-3">{w.submissions.map(s => (
                <div key={s.id}><p className="text-sm font-medium">{s.task_title}</p><p className="whitespace-pre-wrap rounded bg-muted p-2 text-sm">{s.response_text}</p>
                  {s.response_url && <a className="text-sm text-primary underline" href={s.response_url} target="_blank" rel="noreferrer">{s.response_url}</a>}</div>
              ))}</div>
              <Textarea className="mt-3" aria-label={`Comment for ${w.name}`} placeholder="Comment (required for Needs Improvement)" value={comments[w.worker_id] ?? ''} onChange={e => setComments(p => ({ ...p, [w.worker_id]: e.target.value }))} />
              <div className="mt-2 flex gap-2">
                <Button size="sm" disabled={busy !== null} onClick={() => void decide(w.worker_id, true)}>Mark Qualified</Button>
                <Button size="sm" variant="outline" disabled={busy !== null || !(comments[w.worker_id] ?? '').trim()} onClick={() => void decide(w.worker_id, false)}>Needs Improvement</Button>
              </div>
            </article>
          ))}
        </div>
      )}
      <SampleTaskEditor />
    </section>
  );
}
