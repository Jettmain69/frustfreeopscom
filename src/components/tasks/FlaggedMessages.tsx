import { professionalWording } from "@/lib/member-wording";
import { useEffect, useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { supabase } from '@/integrations/supabase/client';
import { timestamp } from '@/lib/disputes';

type Flagged = { id: string; task_id: string; task_title: string; sender_id: string; sender_name: string; body: string; flag_reasons: string[]; created_at: string };
const LABELS: Record<string, string> = { email: 'Email address', phone: 'Phone number', external_app: 'Outside messaging app' };

export function FlaggedMessages() {
  const [page, setPage] = useState(0);
  const [rows, setRows] = useState<Flagged[]>([]);
  const [total, setTotal] = useState(0);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    setLoading(true);
    void supabase.rpc('admin_flagged_messages', { _page: page }).then(({ data, error }) => {
      if (error) setError('Flagged messages could not be loaded.');
      else { const d = data as { total: number; messages: Flagged[] }; setRows(d.messages); setTotal(d.total); setError(''); }
      setLoading(false);
    });
  }, [page]);
  return <section className="pt-5">
    <h2 className="text-xl font-semibold">Flagged Messages ({total})</h2>
    <p className="mt-1 text-sm text-muted-foreground">Messages that may share contact details or move the conversation off the platform. They were delivered, not blocked.</p>
    {error && <p role="alert" className="mt-3 text-sm text-destructive">{professionalWording(error)}</p>}
    {loading ? <p role="status" className="py-6 text-muted-foreground">Loading flagged messages…</p> : <div className="mt-4 divide-y divide-border border-y border-border">
      {!rows.length && <p className="py-6 text-muted-foreground">No flagged messages.</p>}
      {rows.map(m => <article key={m.id} className="space-y-2 py-4 text-sm">
        <div className="flex flex-wrap items-center gap-2"><span className="font-semibold">{m.sender_name}</span><span className="text-muted-foreground">on {m.task_title}</span><time className="text-xs text-muted-foreground" dateTime={m.created_at}>{timestamp(m.created_at)}</time></div>
        <p className="whitespace-pre-wrap break-words">{m.body}</p>
        <div className="flex flex-wrap gap-1">{m.flag_reasons.map(r => <Badge key={r} variant="destructive">{LABELS[r] ?? r}</Badge>)}</div>
      </article>)}
    </div>}
    {total > 25 && <div className="mt-4 flex items-center justify-between"><Button variant="outline" disabled={page === 0} onClick={() => setPage(p => p - 1)}>Previous</Button><span>Page {page + 1}</span><Button variant="outline" disabled={(page + 1) * 25 >= total} onClick={() => setPage(p => p + 1)}>Next</Button></div>}
  </section>;
}
