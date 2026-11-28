import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, LoaderCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { supabase } from '@/integrations/supabase/client';
import type { Tables } from '@/integrations/supabase/types';

type QTask = Tables<'qualification_tasks'>;
type QSub = Tables<'qualification_submissions'>;
type QReview = Tables<'qualification_reviews'>;

export function WorkerQualification({ workerId }: { workerId: string }) {
  const [tasks, setTasks] = useState<QTask[]>([]);
  const [subs, setSubs] = useState<Record<string, QSub>>({});
  const [review, setReview] = useState<QReview | null>(null);
  const [drafts, setDrafts] = useState<Record<string, { text: string; url: string }>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    const [t, s, r] = await Promise.all([
      supabase.from('qualification_tasks').select('*').eq('active', true).order('position'),
      supabase.from('qualification_submissions').select('*').eq('worker_id', workerId),
      supabase.from('qualification_reviews').select('*').eq('worker_id', workerId).order('created_at', { ascending: false }).limit(1),
    ]);
    if (t.error || s.error) { setError('Qualification tasks could not be loaded.'); return; }
    setTasks(t.data); setSubs(Object.fromEntries(s.data.map(x => [x.qualification_task_id, x]))); setReview(r.data?.[0] ?? null);
  }, [workerId]);
  useEffect(() => { void load(); }, [load]);

  const submit = async (id: string) => {
    const d = drafts[id] ?? { text: '', url: '' };
    setBusy(id); setError('');
    const { error: e } = await supabase.rpc('submit_qualification_task', { _qualification_task_id: id, _response_text: d.text, _response_url: d.url || null });
    setBusy(null);
    if (e) { setError(e.message); return; }
    setDrafts(p => ({ ...p, [id]: { text: '', url: '' } })); await load();
  };

  const done = tasks.filter(t => subs[t.id]).length;
  return (
    <section className="mt-6 rounded-lg border border-border bg-card p-5" aria-labelledby="qualification-heading">
      <h2 id="qualification-heading" className="text-lg font-semibold">Get qualified to accept tasks</h2>
      <p className="mt-1 text-sm text-muted-foreground">You can browse tasks now. Complete these short sample tasks so our team can review your work — once you're qualified you can click "I'm Interested" and appear in premium matches. {done} of {tasks.length} submitted.</p>
      {review?.decision === 'needs_improvement' && <Alert className="mt-4"><AlertDescription><span className="font-medium">Needs improvement:</span> {review.comment} — update your answers and resubmit.</AlertDescription></Alert>}
      {error && <p role="alert" className="mt-3 text-sm text-destructive">{error}</p>}
      <div className="mt-4 space-y-4">
        {tasks.map(t => {
          const sub = subs[t.id]; const d = drafts[t.id] ?? { text: '', url: '' };
          return (
            <article key={t.id} className="rounded-md border border-border p-4">
              <h3 className="flex items-center gap-2 font-medium">{sub && <CheckCircle2 className="h-4 w-4 text-primary" aria-label="Submitted" />}{t.title}</h3>
              <p className="mt-1 whitespace-pre-wrap text-sm text-muted-foreground">{t.instructions}</p>
              {sub && <p className="mt-2 whitespace-pre-wrap rounded bg-muted p-2 text-sm">{sub.response_text}</p>}
              <Textarea className="mt-3" aria-label={`Answer for ${t.title}`} placeholder={sub ? 'Update your answer' : 'Your answer'} value={d.text} onChange={e => setDrafts(p => ({ ...p, [t.id]: { ...d, text: e.target.value } }))} maxLength={8000} />
              <Input className="mt-2" aria-label={`Link for ${t.title}`} placeholder="Optional link (https://...)" value={d.url} onChange={e => setDrafts(p => ({ ...p, [t.id]: { ...d, url: e.target.value } }))} />
              <Button className="mt-2" size="sm" disabled={!d.text.trim() || busy !== null} onClick={() => void submit(t.id)}>{busy === t.id && <LoaderCircle className="animate-spin" aria-hidden="true" />}{sub ? 'Resubmit' : 'Submit'}</Button>
            </article>
          );
        })}
      </div>
    </section>
  );
}
