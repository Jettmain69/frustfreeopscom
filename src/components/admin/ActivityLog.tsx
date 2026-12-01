import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { describeActivity } from '@/lib/activity';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

type Entry = { id: string; admin_id: string; admin_name: string | null; action_type: string; target_type: string; target_id: string | null; details: unknown; created_at: string };
type Result = { total: number; entries: Entry[]; admins: { admin_id: string; name: string | null }[]; actions: string[] };
export function ActivityLog() {
  const [admin, setAdmin] = useState('all'); const [action, setAction] = useState('all'); const [page, setPage] = useState(0);
  const { data, isLoading, error, refetch } = useQuery({ queryKey: ['admin-activity', admin, action, page], queryFn: async () => {
    const { data, error } = await supabase.rpc('admin_activity_list', { _admin_id: admin === 'all' ? undefined : admin, _action_type: action === 'all' ? undefined : action, _page: page });
    if (error) throw error; return data as unknown as Result;
  } });
  return <section className="space-y-5 pt-5"><h2 className="text-xl font-semibold">Activity Log</h2>
    <div className="flex flex-wrap items-end gap-4"><div className="min-w-48 space-y-2"><Label htmlFor="activity-admin">Admin</Label><Select value={admin} onValueChange={v => { setAdmin(v); setPage(0); }}><SelectTrigger id="activity-admin"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">All admins</SelectItem>{data?.admins.map(a => <SelectItem key={a.admin_id} value={a.admin_id}>{a.name ?? a.admin_id}</SelectItem>)}</SelectContent></Select></div>
      <div className="min-w-48 space-y-2"><Label htmlFor="activity-action">Action type</Label><Select value={action} onValueChange={v => { setAction(v); setPage(0); }}><SelectTrigger id="activity-action"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">All actions</SelectItem>{data?.actions.map(a => <SelectItem key={a} value={a}>{a.replace(/_/g, ' ')}</SelectItem>)}</SelectContent></Select></div>
      <Button variant="outline" onClick={() => { setAdmin('all'); setAction('all'); setPage(0); }}>Clear filters</Button><Button variant="outline" onClick={() => void refetch()}>Refresh</Button>
    </div>
    {isLoading ? <p role="status">Loading activity…</p> : error ? <p role="alert" className="text-destructive">Activity could not be loaded.</p> : <>
      <p className="text-sm text-muted-foreground">{data?.total ?? 0} recorded actions</p>
      <div className="divide-y divide-border border-y border-border">{data?.entries.map(e => <article key={e.id} className="py-4"><div className="flex flex-wrap justify-between gap-2"><h3 className="font-medium capitalize">{e.action_type.replace(/_/g, ' ')}</h3><time className="text-xs text-muted-foreground">{new Date(e.created_at).toLocaleString()}</time></div><p className="mt-1 text-sm">{e.admin_name ?? e.admin_id}</p><p className="mt-1 break-all text-xs text-muted-foreground">{e.target_type} · {e.target_id ?? 'Global setting'}</p><details className="mt-3"><summary className="cursor-pointer text-sm text-primary">View details</summary><ul className="mt-2 space-y-1 rounded-md bg-muted p-3 text-sm">{describeActivity(e.details).map((line, i) => <li key={i} className={i === 0 ? 'font-medium' : 'break-words text-muted-foreground'}>{line}</li>)}</ul></details></article>)}</div>
      {!data?.entries.length && <p className="text-sm text-muted-foreground">No activity matches these filters.</p>}
      {(data?.total ?? 0) > 25 && <div className="flex items-center gap-3"><Button variant="outline" disabled={page === 0} onClick={() => setPage(p => p - 1)}>Previous</Button><span>Page {page + 1}</span><Button variant="outline" disabled={(page + 1) * 25 >= (data?.total ?? 0)} onClick={() => setPage(p => p + 1)}>Next</Button></div>}
    </>}
  </section>;
}