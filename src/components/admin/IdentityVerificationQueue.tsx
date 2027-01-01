import { professionalWording } from "@/lib/member-wording";
import { useCallback, useEffect, useState } from 'react';
import { Check, X, RefreshCw, FileText } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import type { Tables } from '@/integrations/supabase/types';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
type Submission = Tables<'identity_verification_submissions'> & { name: string; email: string; country: string | null; role: string; url?: string };
export function IdentityVerificationQueue() {
  const [rows, setRows] = useState<Submission[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(0);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [reasons, setReasons] = useState<Record<string, string>>({});
  const load = useCallback(async () => {
    setLoading(true); setError('');
    const { data, error: e } = await supabase.rpc('admin_identity_verification_queue', { _page: page });
    if (e) { setError('Identity submissions could not be loaded. Try again.'); setLoading(false); return; }
    const result = data as unknown as { total: number; submissions: Submission[] };
    const withUrls = await Promise.all(result.submissions.map(async s => {
      const { data: link } = await supabase.storage.from('identity-verification').createSignedUrl(s.file_path, 300);
      return { ...s, url: link?.signedUrl };
    }));
    setRows(withUrls); setTotal(result.total); setLoading(false);
  }, [page]);
  useEffect(() => { void load(); }, [load]);
  const review = async (id: string, verified: boolean) => {
    const reason = reasons[id]?.trim() ?? '';
    if (!verified && !reason) { setError('Add a rejection reason before rejecting.'); return; }
    setBusy(id); setError('');
    const { error: e } = await supabase.rpc('admin_review_identity_verification', { _submission_id: id, _verified: verified, _reason: reason });
    if (e) setError(e.message); else await load();
    setBusy(null);
  };
  return <section className="space-y-5 pt-5">
    <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="text-xl font-semibold">Identity Verification Queue ({total})</h2><Button variant="outline" size="icon" aria-label="Refresh identity queue" title="Refresh identity queue" onClick={() => void load()}><RefreshCw className="h-4 w-4" /></Button></div>
    {error && <p role="alert" className="text-sm text-destructive">{professionalWording(error)}</p>}
    {loading ? <p role="status" className="py-6 text-muted-foreground">Loading submissions…</p> : !rows.length ? <p className="py-6 text-muted-foreground">No pending identity reviews.</p> : <div className="grid gap-5">{rows.map(s => <article key={s.id} className="grid min-w-0 gap-5 rounded-lg border border-border bg-card p-5 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <div className="min-w-0"><h3 className="break-words font-semibold">{s.name}</h3><p className="mt-1 break-all text-sm text-muted-foreground">{s.email}</p><div className="mt-3 flex flex-wrap gap-2"><Badge variant="outline">{s.role === 'worker' ? 'Professional' : 'Client'}</Badge><Badge variant="outline">Pending review</Badge></div><p className="mt-3 text-xs text-muted-foreground">Submitted {new Date(s.submitted_at).toLocaleString()}{s.country ? ` · ${s.country}` : ''}</p><p className="mt-3 whitespace-pre-wrap break-words text-sm">{s.note || 'No note provided.'}</p>
      <div className="mt-5 space-y-2"><Label htmlFor={`reject-${s.id}`}>Rejection reason</Label><Textarea id={`reject-${s.id}`} rows={2} maxLength={1000} value={reasons[s.id] ?? ''} onChange={e => setReasons(old => ({ ...old, [s.id]: e.target.value }))} /></div><div className="mt-4 flex flex-wrap gap-2"><Button size="sm" disabled={busy !== null} onClick={() => void review(s.id, true)}><Check />Mark Verified</Button><Button size="sm" variant="destructive" disabled={busy !== null || !reasons[s.id]?.trim()} onClick={() => void review(s.id, false)}><X />Reject</Button></div></div>
      <div className="min-w-0">{s.url ? <>{!s.file_path.endsWith('.pdf') && <img src={s.url} alt={`Identity document submitted by ${s.name}`} className="max-h-96 w-full rounded-md border border-border object-contain" />}<Button asChild variant="outline" className="mt-3"><a href={s.url} target="_blank" rel="noopener noreferrer"><FileText />Open private document</a></Button></> : <p role="alert" className="text-sm text-destructive">Document preview unavailable. Refresh to retry.</p>}</div>
    </article>)}</div>}
    {total > 25 && <div className="flex items-center justify-between gap-3"><Button variant="outline" disabled={page === 0} onClick={() => setPage(p => p - 1)}>Previous</Button><span className="text-sm">Page {page + 1}</span><Button variant="outline" disabled={(page + 1) * 25 >= total} onClick={() => setPage(p => p + 1)}>Next</Button></div>}
  </section>;
}