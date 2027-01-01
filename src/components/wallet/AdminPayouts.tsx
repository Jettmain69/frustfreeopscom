import { professionalWording } from "@/lib/member-wording";
import { useCallback, useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { money } from '@/lib/currency';
import { timestamp } from '@/lib/disputes';
import { payoutStatusLabel } from '@/lib/payouts';
import type { Tables } from '@/integrations/supabase/types';

type Request = Tables<'payout_requests'> & { worker_name: string; worker_email: string };
type Result = { liability: number; outstanding: number; total: number; requests: Request[] };

// Read-only ledger: withdrawals are sent and settled automatically by Whop.
export function AdminPayouts() {
 const [result, setResult] = useState<Result | null>(null);
 const [page, setPage] = useState(0);
 const [loading, setLoading] = useState(true);
 const [error, setError] = useState('');
 const load = useCallback(async () => {
  setLoading(true); setError('');
  const response = await supabase.rpc('admin_payout_requests', { _page: page });
  if (response.error) setError('Payouts could not be loaded. Please try again.');
  else setResult(response.data as unknown as Result);
  setLoading(false);
 }, [page]);
 useEffect(() => { void load(); }, [load]);
 return <section className="space-y-5 pt-5">
  <div className="flex items-center justify-between gap-3"><div><h2 className="text-xl font-semibold">Payouts</h2><p className="text-sm text-muted-foreground">Professionals withdraw automatically through Whop. This list is a record only.</p></div><Button size="icon" variant="outline" aria-label="Refresh payouts" title="Refresh payouts" onClick={() => void load()}><RefreshCw className="h-4 w-4" /></Button></div>
  <dl className="grid gap-6 border-y border-border py-6 sm:grid-cols-2"><div><dt className="text-sm text-muted-foreground">In-flight payouts</dt><dd className="mt-2 text-4xl font-semibold tabular-nums">{result ? money(result.liability) : '—'}</dd><p className="mt-2 text-sm text-muted-foreground">{result?.outstanding ?? 0} not yet paid or returned</p></div><div><dt className="text-sm text-muted-foreground">All withdrawals</dt><dd className="mt-2 text-4xl font-semibold tabular-nums">{result?.total ?? '—'}</dd></div></dl>
  {error && <p role="alert" className="text-sm text-destructive">{professionalWording(error)}</p>}
  {loading ? <p role="status">Loading payouts…</p> : !error && <div className="divide-y divide-border border-b border-border">
   {!result?.requests.length && <p className="py-6 text-muted-foreground">No withdrawals yet.</p>}
   {result?.requests.map(r => <article key={r.id} className="flex flex-wrap items-start justify-between gap-4 py-5"><div className="min-w-0 space-y-1"><h3 className="break-words font-semibold">{r.worker_name}</h3><p className="break-all text-sm text-muted-foreground">{r.worker_email}</p><p className="text-sm text-muted-foreground">Requested {timestamp(r.requested_at)}{r.completed_at ? ` · Paid ${timestamp(r.completed_at)}` : ''}{r.failed_at ? ` · Failed ${timestamp(r.failed_at)}` : ''}</p><p className="break-all font-mono text-xs text-muted-foreground">Transfer {r.whop_transfer_id ?? '—'} · Payout {r.whop_payout_id ?? '—'}</p>{r.failure_reason && <p className="text-sm text-muted-foreground">{r.failure_reason}</p>}</div><div className="flex flex-col items-end gap-2"><span className="text-xl font-semibold tabular-nums">{money(r.amount)}</span><Badge variant={['failed', 'manual_review', 'reversal_pending'].includes(r.status) ? 'destructive' : r.status === 'completed' ? 'default' : 'outline'}>{payoutStatusLabel(r.status)}</Badge></div></article>)}
  </div>}
  {(result?.total ?? 0) > 25 && <div className="flex items-center justify-between"><Button variant="outline" disabled={page === 0 || loading} onClick={() => setPage(p => p - 1)}>Previous</Button><span>Page {page + 1}</span><Button variant="outline" disabled={loading || (page + 1) * 25 >= (result?.total ?? 0)} onClick={() => setPage(p => p + 1)}>Next</Button></div>}
 </section>;
}
