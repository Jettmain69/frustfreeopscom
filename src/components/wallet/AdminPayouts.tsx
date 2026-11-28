import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, RefreshCw } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { money } from '@/lib/currency';
import { payoutLabel } from '@/lib/wallet';
import { timestamp } from '@/lib/disputes';
import type { Tables } from '@/integrations/supabase/types';

type Request = Tables<'payout_requests'> & { worker_name: string; worker_email: string };
type Result = { liability: number; total: number; requests: Request[] };
export function AdminPayouts() {
 const [result, setResult] = useState<Result | null>(null);
 const [page, setPage] = useState(0);
 const [loading, setLoading] = useState(true);
 const [error, setError] = useState('');
 const [selected, setSelected] = useState<Request | null>(null);
 const [busy, setBusy] = useState(false);
 const load = useCallback(async () => {
  setLoading(true); setError('');
  const response = await supabase.rpc('admin_payout_requests', { _page: page });
  if (response.error) setError('Payout requests could not be loaded. Please try again.');
  else setResult(response.data as unknown as Result);
  setLoading(false);
 }, [page]);
 useEffect(() => { void load(); }, [load]);
 const markPaid = async () => {
  if (!selected) return;
  setBusy(true); setError('');
  const response = await supabase.rpc('admin_mark_payout_paid', { _request_id: selected.id });
  setBusy(false); setSelected(null);
  if (response.error) setError(response.error.message);
  else { if (result?.requests.length === 1 && page > 0) setPage(p => p - 1); else await load(); }
 };
 return <section className="space-y-5 pt-5">
  <div className="flex items-center justify-between gap-3"><h2 className="text-xl font-semibold">Payout Requests</h2><Button size="icon" variant="outline" aria-label="Refresh payout requests" title="Refresh payout requests" onClick={() => void load()}><RefreshCw className="h-4 w-4" /></Button></div>
  <dl className="grid gap-6 border-y border-border py-6 sm:grid-cols-2"><div><dt className="text-sm text-muted-foreground">Outstanding payout liability</dt><dd className="mt-2 text-4xl font-semibold tabular-nums">{result ? money(result.liability) : '—'}</dd><p className="mt-2 text-sm text-muted-foreground">Pending and processing withdrawals</p></div><div><dt className="text-sm text-muted-foreground">Outstanding requests</dt><dd className="mt-2 text-4xl font-semibold tabular-nums">{result?.total ?? '—'}</dd></div></dl>
  {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
  {loading ? <p role="status">Loading payout requests…</p> : !error && <div className="divide-y divide-border border-b border-border">
   {!result?.requests.length && <p className="py-6 text-muted-foreground">No outstanding payout requests.</p>}
   {result?.requests.map(r => <article key={r.id} className="flex flex-wrap items-center justify-between gap-4 py-5"><div className="min-w-0"><h3 className="break-words font-semibold">{r.worker_name}</h3><p className="break-all text-sm text-muted-foreground">{r.worker_email}</p><p className="mt-2 text-sm text-muted-foreground">{timestamp(r.requested_at)} · {payoutLabel(r.payout_preference)}</p><p className="mt-1 text-sm capitalize">{r.status}</p></div><div className="flex flex-wrap items-center gap-4"><span className="text-xl font-semibold tabular-nums">{money(r.amount)}</span><Button variant="outline" disabled={busy} onClick={() => setSelected(r)}><CheckCircle2 />Mark as Paid</Button></div></article>)}
  </div>}
  {(result?.total ?? 0) > 25 && <div className="flex items-center justify-between"><Button variant="outline" disabled={page === 0 || loading} onClick={() => setPage(p => p - 1)}>Previous</Button><span>Page {page + 1}</span><Button variant="outline" disabled={loading || (page + 1) * 25 >= (result?.total ?? 0)} onClick={() => setPage(p => p + 1)}>Next</Button></div>}
  <AlertDialog open={Boolean(selected)} onOpenChange={open => { if (!open && !busy) setSelected(null); }}><AlertDialogContent className="workspace-theme"><AlertDialogHeader><AlertDialogTitle>Record this payout as paid?</AlertDialogTitle><AlertDialogDescription>Confirm that you have already paid {selected?.worker_name} {money(selected?.amount ?? 0)} outside FrustFreeOps. This records completion only and does not transfer money.</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel disabled={busy}>Cancel</AlertDialogCancel><AlertDialogAction disabled={busy} onClick={e => { e.preventDefault(); void markPaid(); }}>Confirm paid</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog>
 </section>;
}
