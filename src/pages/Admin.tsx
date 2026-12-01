import { useCallback, useEffect, useState } from 'react';
import { RevenueOverview } from '@/components/admin/RevenueOverview';
import { RatingReview } from '@/components/admin/RatingReview';
import { ActivityLog } from '@/components/admin/ActivityLog';
import { AppHeader } from '@/components/app/AppHeader';
import { Link, Navigate } from 'react-router-dom';
import { LoaderCircle, ChevronDown, ChevronUp, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { TaskStatusBadge } from '@/components/tasks/TaskStatusBadge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { AdminReports } from '@/components/admin/AdminReports';
import { SupportTickets } from '@/components/admin/SupportTickets';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useAuth } from '@/contexts/auth-context';
import { supabase } from '@/integrations/supabase/client';
import { toast } from '@/hooks/use-toast';
import { DisputeEvidence } from '@/components/tasks/DisputeEvidence';
import { TASK_STATUSES, money, timestamp } from '@/lib/disputes';
import type { AdminTask } from '@/lib/disputes';
import { AdminPayouts } from '@/components/wallet/AdminPayouts';
import { FlaggedMessages } from '@/components/tasks/FlaggedMessages';
import { AdminUsers } from '@/components/admin/AdminUsers';
import { PricingReview } from '@/components/admin/PricingReview';
import { TaskPayments } from '@/components/admin/TaskPayments';
import { QualificationReview } from '@/components/admin/QualificationReview';

type Overview = { approved_count: number; unverified_workers: { user_id: string; name: string; email: string; rating_avg: number }[] };

function AdminTasks({ mode, refresh, onResolved }: { mode: 'disputed' | 'resolved' | 'all'; refresh: number; onResolved: () => void }) {
  const [status, setStatus] = useState('all');
  const [from, setFrom] = useState(''); const [to, setTo] = useState('');
  const [page, setPage] = useState(0);
  const [result, setResult] = useState<{ tasks: AdminTask[]; total: number } | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let active = true;
    setLoading(true); setError('');
    if (from && to && from > to) { setError('Start date must be on or before end date.'); setLoading(false); return; }
    void supabase.rpc('admin_task_list', { _status: mode === 'all' ? status === 'all' ? undefined : status : mode, _from: from || undefined, _to: to || undefined, _page: page }).then(({ data, error: listError }) => {
      if (!active) return;
      if (listError) { setError('Tasks could not be loaded. Please try again.'); setResult(null); }
      else setResult(data as unknown as { tasks: AdminTask[]; total: number });
      setLoading(false);
    });
    return () => { active = false; };
  }, [mode, status, from, to, page, refresh, retry]);
  const toggle = (id: string) => setExpanded(old => { const next = new Set(old); if (next.has(id)) next.delete(id); else next.add(id); return next; });
  return <div className="space-y-5 pt-4">
    <h2 className="text-xl font-semibold">{mode === 'disputed' ? 'Disputed tasks' : mode === 'resolved' ? 'Resolved disputes' : 'All tasks'}</h2>
    <div className="flex flex-wrap items-end gap-4">
      {mode === 'all' && <div className="min-w-40 space-y-2"><Label htmlFor="audit-status">Status</Label><Select value={status} onValueChange={v => { setStatus(v); setPage(0); }}><SelectTrigger id="audit-status"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">All statuses</SelectItem>{TASK_STATUSES.map(s => <SelectItem key={s} value={s}>{s.charAt(0).toUpperCase() + s.slice(1)}</SelectItem>)}</SelectContent></Select></div>}
      <div className="space-y-2"><Label htmlFor={`audit-from-${mode}`}>Created from (UTC)</Label><Input id={`audit-from-${mode}`} type="date" value={from} onChange={e => { setFrom(e.target.value); setPage(0); }} /></div>
      <div className="space-y-2"><Label htmlFor={`audit-to-${mode}`}>Created through (UTC)</Label><Input id={`audit-to-${mode}`} type="date" value={to} onChange={e => { setTo(e.target.value); setPage(0); }} /></div>
      <Button variant="outline" onClick={() => { setFrom(''); setTo(''); setStatus('all'); setPage(0); }}>Clear filters</Button>
      <Button size="icon" variant="outline" title="Refresh tasks" aria-label="Refresh tasks" onClick={() => setRetry(n => n + 1)}><RefreshCw className="h-4 w-4" /></Button>
    </div>
    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    {loading ? <p role="status" className="py-8 text-muted-foreground">Loading tasks…</p> : !error && <>
      <p className="text-sm text-muted-foreground">{result?.total ?? 0} tasks</p>
      <div className="grid gap-4">
        {!result?.tasks.length && <p className="py-8 text-sm text-muted-foreground">No tasks match these filters.</p>}
        {result?.tasks.map(task => {
          const open = mode !== 'all' || expanded.has(task.id);
          return <article key={task.id} className="min-w-0 rounded-lg border border-border bg-card p-5 sm:p-6">
            <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-start">
              <div className="min-w-0"><h2 className="break-words text-lg font-semibold">{task.title}</h2><p className="mt-1 break-all text-xs text-muted-foreground">Task ID: {task.id}</p><p className="mt-2 text-sm text-muted-foreground">{task.category} · {timestamp(task.created_at)}</p></div>
               <div className="flex flex-wrap items-center gap-3 sm:justify-end"><TaskStatusBadge status={task.status} /><span className="font-semibold tabular-nums">{task.approved_price === null && task.min_price !== null && task.max_price !== null ? `${money(task.min_price)} – ${money(task.max_price)}` : money(task.approved_price ?? task.price)}</span>{mode === 'all' && <Button size="sm" variant="outline" aria-expanded={open} onClick={() => toggle(task.id)}>{open ? <ChevronUp /> : <ChevronDown />}{open ? 'Hide details' : 'View details'}</Button>}</div>
            </div>
            {open && <DisputeEvidence task={task} onResolved={onResolved} />}
          </article>;
        })}
      </div>
      {(result?.total ?? 0) > 25 && <div className="flex items-center justify-between gap-3"><Button variant="outline" disabled={page === 0} onClick={() => setPage(p => p - 1)}>Previous</Button><span className="text-sm text-muted-foreground">Page {page + 1} of {Math.ceil((result?.total ?? 0) / 25)}</span><Button variant="outline" disabled={(page + 1) * 25 >= (result?.total ?? 0)} onClick={() => setPage(p => p + 1)}>Next</Button></div>}
    </>}
  </div>;
}

export default function Admin() {
  const { user, loading, teamRole } = useAuth();
  const [data, setData] = useState<Overview | null>(null);
  const [disputedCount, setDisputedCount] = useState<number | null>(null);
  const [error, setError] = useState('');
  const [refresh, setRefresh] = useState(0);
  const [tab, setTab] = useState('pricing');
  const load = useCallback(async () => {
    const [result, disputes] = await Promise.all([
      supabase.rpc('admin_overview'),
      supabase.rpc('admin_task_list', { _status: 'disputed', _page: 0 }),
    ]);
    setDisputedCount(disputes.error ? null : (disputes.data as unknown as { total: number }).total);
    if (result.error || disputes.error) setError('Admin overview could not be loaded.');
    else { setData(result.data as unknown as Overview); setError(''); }
  }, []);
  useEffect(() => {
    if (!loading && user && teamRole) void load();
  }, [user, loading, teamRole, load]);
  if (loading) return <main className="workspace-theme flex min-h-screen items-center justify-center bg-background"><LoaderCircle className="h-6 w-6 animate-spin text-primary" aria-label="Loading admin" /></main>;
  if (!user) return <Navigate to="/auth" replace />;
  if (!teamRole) return <Navigate to="/dashboard" replace />;
  const resolved = () => { setRefresh(n => n + 1); setTab('resolved'); void load(); };
  return <main className="workspace-theme min-h-screen bg-background text-foreground"><AppHeader /><section className="container px-4 py-10 sm:px-6">
    <div className="flex flex-wrap items-center justify-between gap-4"><div><h1 className="text-3xl">Admin</h1><p className="mt-2 break-all text-sm text-muted-foreground">{user.email}</p></div></div>
    <section aria-labelledby="overview-heading" className="my-8 border-y border-border py-6">
      <h2 id="overview-heading" className="mb-5 text-xl font-semibold">Marketplace overview</h2>
      <dl className="grid divide-y divide-border sm:grid-cols-3 sm:divide-x sm:divide-y-0">
        <div className="pb-5 sm:pb-0 sm:pr-6"><dt className="text-sm font-medium text-muted-foreground">Approved tasks</dt><dd className="mt-2 text-4xl font-semibold tabular-nums">{data?.approved_count ?? '—'}</dd></div>
        <div className="py-5 sm:px-6 sm:py-0"><dt className="text-sm font-medium text-muted-foreground">Disputed tasks</dt><dd className="mt-2 text-4xl font-semibold tabular-nums">{disputedCount ?? '—'}</dd></div>
        <div className="pt-5 sm:pl-6 sm:pt-0"><dt className="text-sm font-medium text-muted-foreground">Unverified workers</dt><dd className="mt-2 text-4xl font-semibold tabular-nums">{data?.unverified_workers.length ?? '—'}</dd></div>
      </dl>
    </section>
    {error && <p role="alert" className="mb-4 text-sm text-destructive">{error} <Button variant="outline" size="sm" onClick={() => void load()}>Retry</Button></p>}
    <Tabs value={tab} onValueChange={setTab}>
      <div className="mb-3 flex justify-end"><Link to="/admin/suggestions" className="text-sm font-medium text-primary hover:underline">View Suggestion Box →</Link></div><TabsList className="h-auto w-full flex-wrap justify-start gap-1"><TabsTrigger value="revenue">Revenue</TabsTrigger><TabsTrigger value="pricing">Pricing Review</TabsTrigger><TabsTrigger value="payments">Payments & Take-downs</TabsTrigger><TabsTrigger value="disputed">Disputed Tasks</TabsTrigger><TabsTrigger value="resolved">Resolved Disputes</TabsTrigger><TabsTrigger value="all">All Tasks</TabsTrigger><TabsTrigger value="workers">Workers</TabsTrigger><TabsTrigger value="qualification">Qualification Review</TabsTrigger><TabsTrigger value="payouts">Payouts</TabsTrigger><TabsTrigger value="flagged">Flagged Messages</TabsTrigger><TabsTrigger value="users">Users</TabsTrigger><TabsTrigger value="reports">Reports</TabsTrigger><TabsTrigger value="support">Support Tickets</TabsTrigger><TabsTrigger value="rating-review">Rating Review</TabsTrigger><TabsTrigger value="activity">Activity Log</TabsTrigger></TabsList>
      <TabsContent value="revenue" className="mt-6"><RevenueOverview /></TabsContent><TabsContent value="pricing"><PricingReview onReviewed={() => { setRefresh(n => n + 1); void load(); }} /></TabsContent>
      <TabsContent value="payments"><TaskPayments /></TabsContent>
      <TabsContent value="qualification"><QualificationReview /></TabsContent>
      <TabsContent value="reports"><AdminReports /></TabsContent>
      <TabsContent value="support"><SupportTickets /></TabsContent>
      <TabsContent value="rating-review"><RatingReview /></TabsContent>
      <TabsContent value="activity"><ActivityLog /></TabsContent>
      <TabsContent value="users"><AdminUsers currentUserId={user.id} /></TabsContent>
      <TabsContent value="flagged"><FlaggedMessages /></TabsContent>
      <TabsContent value="payouts"><AdminPayouts /></TabsContent>
      <TabsContent value="disputed"><AdminTasks mode="disputed" refresh={refresh} onResolved={resolved} /></TabsContent>
      <TabsContent value="resolved"><AdminTasks mode="resolved" refresh={refresh} onResolved={resolved} /></TabsContent>
      <TabsContent value="all"><AdminTasks mode="all" refresh={refresh} onResolved={resolved} /></TabsContent>
      <TabsContent value="workers" className="pt-5"><h2 className="text-xl font-semibold">Unverified workers ({data?.unverified_workers.length ?? '—'})</h2><div className="mt-4 divide-y divide-border border-y border-border">
        {!data ? <p className="py-5 text-sm text-muted-foreground">Loading workers…</p> : !data.unverified_workers.length && <p className="py-5 text-sm text-muted-foreground">Everyone is verified.</p>}
        {data?.unverified_workers.map(w => <div key={w.user_id} className="flex flex-wrap items-center justify-between gap-4 py-5 text-sm"><div className="min-w-0"><p className="break-words font-medium">{w.name}</p><p className="break-all text-muted-foreground">{w.email} · ★ {Number(w.rating_avg).toFixed(1)}</p></div><span className="text-muted-foreground">Whop verification required</span></div>)}
      </div></TabsContent>
    </Tabs>
  </section></main>;
}
