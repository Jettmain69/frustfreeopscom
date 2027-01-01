import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { RefreshCw } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { money } from '@/lib/currency';
import type { Eligibility } from '@/lib/payout-country';
import { COUNTRIES } from '@/lib/signup';

type Worker = {
  user_id: string; name: string; email: string; country: string | null; state: string | null; wallet_balance: number; reasons: Eligibility[];
  whop_approved: boolean; active_tasks: number; open_withdrawals: number; also_client: boolean;
};
type Result = { total: number; with_balance: number; workers: Worker[] };
const REASONS: Partial<Record<Eligibility, string>> = {
  kyc_unavailable: 'No identity checks in this country', sanctioned: 'Sanctioned country', region_restricted: 'Restricted region of Ukraine',
  region_needed: 'Region missing (Ukraine)', payout_unavailable: 'No payout method in this country',
};
const place = (w: Worker) => [w.state, COUNTRIES.find(c => c.code === w.country)?.name ?? w.country].filter(Boolean).join(', ');

/** Read-only: the database decides who appears, and only finance staff and super-admins may load it. */
export function RestrictedWorkers() {
  const [page, setPage] = useState(0);
  const list = useQuery({
    queryKey: ['payout-restricted-workers', page],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('admin_payout_restricted_workers', { _page: page });
      if (error) throw error;
      return data as unknown as Result;
    },
  });
  const data = list.data;
  return <section className="space-y-5 pt-5">
    <div className="flex items-start justify-between gap-3">
      <div><h2 className="text-xl font-semibold">Country restrictions</h2><p className="mt-1 max-w-2xl text-sm text-muted-foreground">Professionals who cannot take new paid work because of where they live. Their accounts, earnings and withdrawals are not blocked by this rule: review anyone with a balance or work in progress.</p></div>
      <Button size="icon" variant="outline" className="shrink-0" aria-label="Refresh country restrictions" title="Refresh country restrictions" onClick={() => void list.refetch()}><RefreshCw className="h-4 w-4" /></Button>
    </div>
    <dl className="grid gap-6 border-y border-border py-6 sm:grid-cols-2">
      <div><dt className="text-sm text-muted-foreground">Restricted, pending review</dt><dd className="mt-2 text-4xl font-semibold tabular-nums">{data?.total ?? '—'}</dd></div>
      <div><dt className="text-sm text-muted-foreground">With a wallet balance</dt><dd className="mt-2 text-4xl font-semibold tabular-nums">{data?.with_balance ?? '—'}</dd></div>
    </dl>
    {list.isError && <p role="alert" className="text-sm text-destructive">The list could not be loaded. <Button variant="outline" size="sm" onClick={() => void list.refetch()}>Retry</Button></p>}
    {list.isLoading ? <p role="status">Loading professionals…</p> : data && !data.workers.length ? <p className="py-6 text-muted-foreground">No professionals are restricted by country.</p>
      : data && <ul className="divide-y divide-border border-b border-border">{data.workers.map(w => <li key={w.user_id} className="flex flex-wrap items-start justify-between gap-4 py-5">
        <div className="min-w-0 space-y-1"><h3 className="break-words font-semibold">{w.name}</h3><p className="break-all text-sm text-muted-foreground">{w.email}</p><p className="text-sm">{place(w)}</p>
          <p className="flex flex-wrap gap-2 pt-1">{w.reasons.map(r => <Badge key={r} variant="outline">{REASONS[r] ?? r}</Badge>)}</p></div>
        <dl className="grid grid-cols-2 gap-x-6 gap-y-1 text-sm sm:text-right">
          <dt className="text-muted-foreground">Wallet balance</dt><dd className="font-semibold tabular-nums">{money(Number(w.wallet_balance))}</dd>
          <dt className="text-muted-foreground">Work in progress</dt><dd className="tabular-nums">{w.active_tasks}</dd>
          <dt className="text-muted-foreground">Open withdrawals</dt><dd className="tabular-nums">{w.open_withdrawals}</dd>
          <dt className="text-muted-foreground">Approved by Whop</dt><dd>{w.whop_approved ? 'Yes' : 'No'}</dd>
          <dt className="text-muted-foreground">Also a client</dt><dd>{w.also_client ? 'Yes' : 'No'}</dd>
        </dl>
      </li>)}</ul>}
    {(data?.total ?? 0) > 25 && <div className="flex items-center justify-between"><Button variant="outline" disabled={page === 0} onClick={() => setPage(p => p - 1)}>Previous</Button><span>Page {page + 1}</span><Button variant="outline" disabled={(page + 1) * 25 >= (data?.total ?? 0)} onClick={() => setPage(p => p + 1)}>Next</Button></div>}
  </section>;
}
