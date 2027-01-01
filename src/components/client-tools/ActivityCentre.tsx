import { useEffect, useState } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Receipt, Search } from 'lucide-react';
import { useAuth } from '@/contexts/auth-context';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { activityLabels, activityStatusLabel, activityStatuses, transactionAmounts, type ActivityRecord } from '@/lib/client-tools';
import { money } from '@/lib/currency';
import { ToolLoading } from './ToolShared';

const initial = { range: 'all', from: '', to: '', type: 'all', status: 'all', sort: 'newest' };
const eventTypes = Object.keys(activityLabels).filter(t => t !== 'other');

export function ActivityCentre({ onOpenTask }: { onOpenTask: (id: string) => void }) {
  const { user } = useAuth();
  const [f, setF] = useState(initial);
  const [page, setPage] = useState(0);
  const [typed, setTyped] = useState('');
  const [search, setSearch] = useState('');
  const [transaction, setTransaction] = useState<ActivityRecord | null>(null);
  // Search runs shortly after typing stops, so the list does not reload on every letter.
  useEffect(() => { const id = window.setTimeout(() => { setSearch(typed.trim()); setPage(0); }, 300); return () => window.clearTimeout(id); }, [typed]);
  const update = (key: keyof typeof f, v: string) => { setF({ ...f, [key]: v }); setPage(0); };
  let from: string | undefined; let to: string | undefined;
  if (f.range === 'custom') { from = f.from ? new Date(`${f.from}T00:00:00`).toISOString() : undefined; to = f.to ? new Date(`${f.to}T23:59:59.999`).toISOString() : undefined; }
  else if (f.range !== 'all') { const start = new Date(); start.setHours(0, 0, 0, 0); if (f.range === '7') start.setDate(start.getDate() - 6); if (f.range === '30') start.setDate(start.getDate() - 29); from = start.toISOString(); }
  const query = useQuery({
    queryKey: ['client-activity', user?.id, f, search, page, from], enabled: !!user, placeholderData: keepPreviousData,
    queryFn: async () => { const { data, error } = await supabase.rpc('client_activity_records', { _from: from, _to: to, _event: f.type === 'all' ? undefined : f.type, _search: search, _status: f.status === 'all' ? undefined : f.status, _oldest: f.sort === 'oldest', _page: page }); if (error) throw error; return data as unknown as { records: ActivityRecord[]; total: number; types: string[] }; },
  });
  const list = query.data?.records ?? [];
  const total = query.data?.total ?? 0;
  const filtered = search !== '' || JSON.stringify(f) !== JSON.stringify(initial);
  const clear = () => { setF(initial); setTyped(''); setSearch(''); setPage(0); };
  const amounts = transactionAmounts(transaction?.transaction ?? null);
  const currency = transaction?.transaction?.currency ?? 'USD';
  return <section className="space-y-5 border-t border-border pt-8" aria-label="Activity Centre">
    <h2 className="text-xl font-semibold">Activity Centre</h2>
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
      <div className="relative"><Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-muted-foreground" aria-hidden="true" /><Input aria-label="Search activity" placeholder="Search by task, professional, category or task ID" className="search-outline pl-9" value={typed} onChange={e => setTyped(e.target.value)} /></div>
      <Select value={f.range} onValueChange={v => update('range', v)}><SelectTrigger aria-label="Activity date range"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="today">Today</SelectItem><SelectItem value="7">Last 7 Days</SelectItem><SelectItem value="30">Last 30 Days</SelectItem><SelectItem value="custom">Custom Range</SelectItem><SelectItem value="all">All Time</SelectItem></SelectContent></Select>
      <Select value={f.type} onValueChange={v => update('type', v)}><SelectTrigger aria-label="Activity type"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">All event types</SelectItem>{eventTypes.map(t => <SelectItem key={t} value={t}>{activityLabels[t]}</SelectItem>)}</SelectContent></Select>
      <Select value={f.status} onValueChange={v => update('status', v)}><SelectTrigger aria-label="Activity status"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">All statuses</SelectItem>{activityStatuses.map(s => <SelectItem key={s} value={s}>{activityStatusLabel(s)}</SelectItem>)}</SelectContent></Select>
      <Select value={f.sort} onValueChange={v => update('sort', v)}><SelectTrigger aria-label="Activity sort"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="newest">Newest First</SelectItem><SelectItem value="oldest">Oldest First</SelectItem></SelectContent></Select>
      <Button variant="outline" disabled={!filtered && typed === ''} onClick={clear}>Clear All Filters</Button>
    </div>
    {f.range === 'custom' && <div className="flex flex-wrap gap-3"><div className="space-y-2"><Label htmlFor="activity-from">From</Label><Input id="activity-from" type="date" value={f.from} onChange={e => update('from', e.target.value)} /></div><div className="space-y-2"><Label htmlFor="activity-to">To</Label><Input id="activity-to" type="date" value={f.to} onChange={e => update('to', e.target.value)} /></div></div>}
    <ToolLoading loading={query.isLoading} error={query.isError} />
    {query.data && <p className="text-sm text-muted-foreground" role="status">{total} {total === 1 ? 'event' : 'events'}{filtered ? ' match' : ''}{search ? ` “${search}”` : ''}</p>}
    {query.data && !list.length && <p className="py-6 text-muted-foreground">No activity matches these filters.</p>}
    <div className={`grid gap-4 sm:grid-cols-2 xl:grid-cols-3 ${query.isPlaceholderData ? 'opacity-60' : ''}`}>{list.map(r => <article key={r.id} className="activity-tile flex min-w-0 flex-col justify-between gap-4 rounded-xl p-5">
      <div className="min-w-0 space-y-1.5">
        <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="font-semibold">{activityLabels[r.event] ?? r.event}</h3><Badge variant="outline">{activityStatusLabel(r.status)}</Badge></div>
        <Button variant="link" className="h-auto max-w-full whitespace-normal p-0 text-left font-medium" onClick={() => onOpenTask(r.task_id)}>{r.title}</Button>
        <p className="text-xs text-muted-foreground">{[r.category, r.pricing_type === 'hourly' ? 'Hourly' : r.pricing_type === 'fixed' ? 'Fixed price' : null, r.worker_name ? `Professional: ${r.worker_name}` : null].filter(Boolean).join(' · ')}</p>
        <p className="break-all text-xs text-muted-foreground">Task {r.task_id}</p>
        <time className="block pt-1 text-xs text-muted-foreground" dateTime={r.created_at}>{new Date(r.created_at).toLocaleString()}</time>
      </div>
      {r.transaction && <div className="pt-1"><Button variant="outline" size="sm" onClick={() => setTransaction(r)}><Receipt aria-hidden="true" />Transaction details</Button></div>}
    </article>)}</div>
    {total > 30 && <div className="flex flex-wrap items-center justify-between gap-3"><Button variant="outline" disabled={page === 0 || query.isFetching} onClick={() => setPage(page - 1)}>Previous</Button><p className="text-sm">Page {page + 1} of {Math.ceil(total / 30)}</p><Button variant="outline" disabled={(page + 1) * 30 >= total || query.isFetching} onClick={() => setPage(page + 1)}>Next</Button></div>}
    <Dialog open={!!transaction} onOpenChange={o => { if (!o) setTransaction(null); }}>
      <DialogContent className="workspace-theme max-h-[90vh] overflow-y-auto">
        <DialogHeader><DialogTitle>Transaction details</DialogTitle><DialogDescription>{transaction?.title}</DialogDescription></DialogHeader>
        {transaction && <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
          {amounts.map(a => <div key={a.label} className={a.label === 'Total' ? 'font-semibold' : ''}><dt className="text-muted-foreground">{a.label}</dt><dd className="tabular-nums">{money(a.amount)} {currency}</dd></div>)}
          <div><dt className="text-muted-foreground">Event</dt><dd>{activityLabels[transaction.event] ?? transaction.event}</dd></div>
          <div><dt className="text-muted-foreground">Status</dt><dd>{activityStatusLabel(transaction.status)}</dd></div>
          {transaction.transaction?.paid_at && <div><dt className="text-muted-foreground">Paid on</dt><dd>{new Date(transaction.transaction.paid_at).toLocaleString()}</dd></div>}
          <div><dt className="text-muted-foreground">Recorded at</dt><dd>{new Date(transaction.created_at).toLocaleString()}</dd></div>
          {transaction.worker_name && <div><dt className="text-muted-foreground">Professional</dt><dd className="break-words">{transaction.worker_name}</dd></div>}
          {transaction.category && <div><dt className="text-muted-foreground">Category</dt><dd className="break-words">{transaction.category}</dd></div>}
          <div className="sm:col-span-2"><dt className="text-muted-foreground">Payment reference</dt><dd className="break-all">{transaction.transaction_reference ?? 'Not recorded'}</dd></div>
          <div className="sm:col-span-2"><dt className="text-muted-foreground">Task ID</dt><dd className="break-all">{transaction.task_id}</dd></div>
        </dl>}
        <Button variant="outline" onClick={() => { if (transaction) onOpenTask(transaction.task_id); setTransaction(null); }}>Open the task</Button>
      </DialogContent>
    </Dialog>
  </section>;
}
