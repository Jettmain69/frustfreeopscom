import { useQuery } from '@tanstack/react-query';
import { Link, useSearchParams } from 'react-router-dom';
import { RefreshCw } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import type { UserDirectory } from '@/lib/admin-users';

export function UnverifiedClients() {
  const [params, setParams] = useSearchParams();
  const search = params.get('clientSearch') ?? '';
  const page = Math.max(0, Number.parseInt(params.get('clientPage') ?? '0', 10) || 0);
  const update = (values: Record<string, string>) => setParams(previous => {
    const next = new URLSearchParams(previous);
    Object.entries(values).forEach(([key, value]) => value ? next.set(key, value) : next.delete(key));
    return next;
  }, { replace: true });
  const query = useQuery({
    queryKey: ['admin-unverified-clients', search, page],
    queryFn: async () => Promise.all(['unverified', 'pending'].map(async status => {
      const { data, error } = await supabase.rpc('admin_users', {
        _search: search, _role: 'client', _verification: status, _sort: 'newest', _page: page,
      });
      if (error) throw error;
      return { status, ...(data as unknown as UserDirectory) };
    })),
  });
  const total = query.data?.reduce((sum, group) => sum + group.total, 0);
  const pages = Math.max(1, ...((query.data ?? []).map(group => Math.ceil(group.total / 25))));

  return <section className="space-y-5 pt-5" aria-labelledby="unverified-clients-heading">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div><h2 id="unverified-clients-heading" className="text-xl font-semibold">Unverified clients{total !== undefined && ` (${total})`}</h2>
        <p className="mt-1 text-sm text-muted-foreground">Clients with an unverified or pending account status. Payment methods are shown separately; a saved card does not verify an account.</p>
        <p className="mt-1 text-sm text-muted-foreground">This is an account-status overview, not a manual identity-review queue. Client posting requirements are unchanged.</p></div>
      <Button variant="outline" size="icon" aria-label="Refresh unverified clients" disabled={query.isFetching} onClick={() => void query.refetch()}><RefreshCw className="h-4 w-4" /></Button>
    </div>
    <div className="max-w-sm space-y-2"><Label htmlFor="unverified-client-search">Search clients</Label><Input id="unverified-client-search" placeholder="Name or email" value={search} onChange={event => update({ clientSearch: event.target.value, clientPage: '' })} /></div>
    {query.isPending ? <p role="status" className="py-6 text-muted-foreground">Loading clients…</p>
      : query.isError ? <p role="alert" className="text-destructive">Clients could not be loaded. <Button variant="outline" onClick={() => void query.refetch()}>Retry</Button></p>
      : total === 0 ? <p className="py-6 text-muted-foreground">No unverified or pending clients match these filters.</p>
      : query.data?.map(group => <div key={group.status} className="space-y-3">
        <h3 className="font-semibold">{group.status === 'pending' ? 'Pending' : 'Unverified'} ({group.total})</h3>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{group.users.map(client => <article key={client.user_id} className="min-w-0 rounded-lg border border-border bg-card/70 p-5 backdrop-blur-xl">
          <h4 className="break-words font-semibold">{client.name || 'No name provided'}</h4><p className="mt-1 break-all text-sm text-muted-foreground">{client.email}</p>
          <dl className="mt-4 space-y-3 text-sm"><div><dt className="text-muted-foreground">Account verification</dt><dd className="mt-1"><Badge variant="outline">{group.status === 'pending' ? 'Pending' : 'Unverified'}</Badge></dd></div>
            <div><dt className="text-muted-foreground">Payment method</dt><dd>{client.payment_method_on_file ? 'On file' : 'Not on file'}</dd></div>
            <div><dt className="text-muted-foreground">Joined (UTC)</dt><dd>{new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeZone: 'UTC' }).format(new Date(client.created_at))}</dd></div>
            <div><dt className="text-muted-foreground">Account access</dt><dd>{client.banned_at ? 'Banned' : client.access_revoked ? 'Revoked' : 'Active'}</dd></div></dl>
          <Button asChild variant="outline" size="sm" className="mt-4"><Link to={`/messages?member=${client.user_id}`}>Message client</Link></Button>
        </article>)}</div>
        {!group.users.length && <p className="text-sm text-muted-foreground">No more {group.status} clients on this page.</p>}
      </div>)}
    {!query.isPending && !query.isError && pages > 1 && <div className="flex items-center justify-between gap-3"><Button variant="outline" disabled={page === 0} onClick={() => update({ clientPage: String(page - 1) })}>Previous</Button><span className="text-sm">Page {page + 1} of {pages}</span><Button variant="outline" disabled={page + 1 >= pages} onClick={() => update({ clientPage: String(page + 1) })}>Next</Button></div>}
  </section>;
}