import { professionalWording } from "@/lib/member-wording";
import { HourlyItems, HourlyMisses } from "@/components/tasks/HourlyWorkspace";
import { useCallback, useEffect, useState } from 'react';
import { DeletionRequests } from "@/components/admin/DeletionRequests";
import { ConnectingSettings } from '@/components/admin/ConnectingSettings';
import { FoundingSettings } from '@/components/admin/FoundingSettings';
import { FoundingBackfill, FoundingMemberships } from '@/components/admin/FoundingMemberships';
import { EarlyAccess } from '@/components/admin/EarlyAccess';
import { RevenueOverview } from '@/components/admin/RevenueOverview';
import { ActivityLog } from '@/components/admin/ActivityLog';
import { AppHeader } from '@/components/app/AppHeader';
import { Link, NavLink, Navigate, useParams, useSearchParams } from 'react-router-dom';
import type { ReactNode } from 'react';
import { LoaderCircle, ChevronDown, ChevronUp, RefreshCw, Users, Scale, Flag, History, DollarSign, ListChecks, Wallet, LifeBuoy, DoorOpen, Award } from 'lucide-react';
import { AdminWaitlist } from '@/components/admin/AdminWaitlist';
import { cn } from '@/lib/utils';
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
import { FinanceReconciliation } from '@/components/wallet/FinanceReconciliation';
import { RestrictedWorkers } from '@/components/wallet/RestrictedWorkers';
import { FinancialHolds } from '@/components/wallet/FinancialHolds';
import { canReconcilePayouts } from '@/lib/payouts';
import { FlaggedMessages } from '@/components/tasks/FlaggedMessages';
import { TeamManagement } from '@/components/admin/TeamManagement';
import { AdminUsers } from '@/components/admin/AdminUsers';
import { UnverifiedClients } from '@/components/admin/UnverifiedClients';
import { PricingReview } from '@/components/admin/PricingReview';
import { TaskPayments } from '@/components/admin/TaskPayments';
import { adminSectionAllowed, teamCan } from '@/lib/team-access';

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
    {error && <p role="alert" className="text-sm text-destructive">{professionalWording(error)}</p>}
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

import Growth from '@/growth/Growth';
const SECTIONS = [
  { id: 'team', label: 'Team Management', icon: Users },
  { id: 'growth', label: 'Growth & Operations', icon: ListChecks },
  { id: 'users', label: 'Users', icon: Users },
  { id: 'founding', label: 'Founding Members', icon: Award },
  { id: 'disputes', label: 'Disputes', icon: Scale },
  { id: 'reports', label: 'Reports', icon: Flag },
  { id: 'activity', label: 'Activity Log', icon: History },
  { id: 'revenue', label: 'Revenue', icon: DollarSign },
  { id: 'tasks', label: 'Tasks', icon: ListChecks },
  { id: 'payouts', label: 'Payouts', icon: Wallet },
  { id: 'support', label: 'Support', icon: LifeBuoy },
  { id: 'waitlist', label: 'Waitlist', icon: DoorOpen },
] as const;

/** Views inside one admin section; the open one is kept in the URL (?view=) so it survives a reload. */
function Views({ views }: { views: { id: string; label: string; content: ReactNode }[] }) {
  const [params, setParams] = useSearchParams();
  const current = views.find(v => v.id === params.get('view'))?.id ?? views[0].id;
  return <Tabs value={current} onValueChange={v => setParams(prev => { const next = new URLSearchParams(prev); next.set('view', v); return next; }, { replace: true })}>
    <TabsList className="h-auto flex-wrap justify-start gap-1">{views.map(v => <TabsTrigger key={v.id} value={v.id}>{v.label}</TabsTrigger>)}</TabsList>
    {views.map(v => <TabsContent key={v.id} value={v.id}>{v.content}</TabsContent>)}
  </Tabs>;
}

export default function Admin() {
  const { user, loading, teamRole } = useAuth();
  const { section } = useParams();
  const [, setParams] = useSearchParams();
  const [data, setData] = useState<Overview | null>(null);
  const [disputedCount, setDisputedCount] = useState<number | null>(null);
  const [error, setError] = useState('');
  const [refresh, setRefresh] = useState(0);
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
    if (!loading && user && teamCan(teamRole, 'tasks')) void load();
  }, [user, loading, teamRole, load]);
  if (loading) return <main className="workspace-theme flex min-h-screen items-center justify-center bg-background"><LoaderCircle className="h-6 w-6 animate-spin text-primary" aria-label="Loading admin" /></main>;
  if (!user) return <Navigate to="/team-login" replace />;
  if (!teamRole) return <Navigate to="/dashboard" replace />;
  const sections = SECTIONS.filter(s => adminSectionAllowed(teamRole, s.id));
  const active = sections.find(s => s.id === section);
  if (!sections.length) return <main className="workspace-theme min-h-screen bg-background p-8 text-foreground"><h1 className="text-2xl">No dashboard sections assigned</h1><p className="mt-4">Contact a Super Admin to review your employee permissions.</p><Button className="mt-4" onClick={() => void supabase.auth.signOut({scope:'local'})}>Sign out</Button></main>;
  if (!active) return <Navigate to={`/admin/${sections[0].id}`} replace />;
  const resolved = () => { setRefresh(n => n + 1); setParams({ view: 'resolved' }, { replace: true }); void load(); };
  const unverified = data?.unverified_workers;

  const content: Record<(typeof SECTIONS)[number]['id'], ReactNode> = {
    growth: <Growth key={[user.id,teamRole].join("-")} />,
    team: <TeamManagement />,
    users: <Views views={[
      { id: 'all', label: 'All users', content: <AdminUsers currentUserId={user.id} /> },
      ...(teamRole === 'super_admin' ? [{ id: 'unverified-clients', label: 'Unverified clients', content: <UnverifiedClients /> }] : []),
      { id: 'unverified', label: `Unverified professionals (${unverified?.length ?? '—'})`, content: <div className="pt-5"><h2 className="text-xl font-semibold">Unverified professionals</h2><div className="mt-4 divide-y divide-border border-y border-border">
        {!unverified ? <p className="py-5 text-sm text-muted-foreground">Loading professionals…</p> : !unverified.length && <p className="py-5 text-sm text-muted-foreground">Everyone is verified.</p>}
        {unverified?.map(w => <div key={w.user_id} className="flex flex-wrap items-center justify-between gap-4 py-5 text-sm"><div className="min-w-0"><p className="break-words font-medium">{w.name}</p><p className="break-all text-muted-foreground">{w.email} · ★ {Number(w.rating_avg).toFixed(1)}</p></div><span className="text-muted-foreground">Whop verification required</span></div>)}
      </div></div> },
      ...(teamRole === 'super_admin' ? [{ id: 'deletions', label: 'Deletion requests', content: <DeletionRequests canDecide /> }] : []),
    ]} />,
    founding: <Views views={[
      { id: 'overview', label: 'Overview & accounts', content: <FoundingSettings /> },
      { id: 'memberships', label: 'Memberships', content: <FoundingMemberships /> },
      { id: 'backfill', label: 'Backfill preview', content: <FoundingBackfill /> },
      ...(teamRole === 'super_admin' ? [{ id: 'early-access', label: 'Early access', content: <EarlyAccess /> }] : []),
    ]} />,
    disputes: <Views views={[
      { id: 'hourly', label: 'Hourly cases', content: <HourlyItems admin /> },
      { id: 'hourly-misses', label: 'Hourly missed deadlines', content: <HourlyMisses /> },
      { id: 'open', label: `Open disputes (${disputedCount ?? '—'})`, content: <AdminTasks mode="disputed" refresh={refresh} onResolved={resolved} /> },
      { id: 'resolved', label: 'Resolved', content: <AdminTasks mode="resolved" refresh={refresh} onResolved={resolved} /> },
    ]} />,
    reports: <Views views={[
      { id: 'members', label: 'Member reports', content: <AdminReports /> },
      { id: 'messages', label: 'Flagged messages', content: <FlaggedMessages /> },
    ]} />,
    activity: <ActivityLog />,
    revenue: <div className="space-y-8 pt-5">
      {teamCan(teamRole, 'tasks') && <dl className="grid gap-4 sm:grid-cols-3">
        {[['Approved tasks', data?.approved_count], ['Open disputes', disputedCount], ['Unverified professionals', unverified?.length]].map(([label, value]) => <div key={String(label)} className="rounded-lg border border-border bg-card p-5"><dt className="text-sm font-medium text-muted-foreground">{label}</dt><dd className="mt-2 text-3xl font-semibold tabular-nums">{value ?? '—'}</dd></div>)}
      </dl>}
      <RevenueOverview />
    </div>,
    tasks: <Views views={[
      { id: 'all', label: 'All tasks', content: <AdminTasks mode="all" refresh={refresh} onResolved={resolved} /> },
      ...(teamRole === 'super_admin' ? [
        { id: 'payments', label: 'Payments & take-downs', content: <TaskPayments /> },
        { id: 'pricing', label: 'Pricing review', content: <PricingReview onReviewed={() => { setRefresh(n => n + 1); void load(); }} /> },
        { id: 'connecting', label: 'Connecting', content: <ConnectingSettings /> },
      ] : []),
    ]} />,
    payouts: canReconcilePayouts(teamRole) ? <Views views={[
      { id: 'all', label: 'All withdrawals', content: <AdminPayouts /> },
      { id: 'reconciliation', label: 'Reconciliation', content: <FinanceReconciliation /> },
      { id: 'holds', label: 'Financial holds', content: <FinancialHolds /> },
      { id: 'countries', label: 'Country restrictions', content: <RestrictedWorkers /> },
    ]} /> : <AdminPayouts />,
    waitlist: <AdminWaitlist />,
    support: <div><div className="flex justify-end"><Link to="/admin/suggestions" className="text-sm font-medium text-primary hover:underline">View Suggestion Box →</Link></div><SupportTickets readOnly={!teamCan(teamRole, 'support')} /></div>,
  };

  return <main className="workspace-theme min-h-screen bg-background text-foreground"><AppHeader /><section className="container px-4 py-10 sm:px-6">
    <div className="border-b border-border pb-6"><h1 className="text-3xl">Admin</h1><p className="mt-2 break-all text-sm text-muted-foreground">{user.email}</p></div>
    {error && <p role="alert" className="mt-4 text-sm text-destructive">{professionalWording(error)} <Button variant="outline" size="sm" onClick={() => void load()}>Retry</Button></p>}
    <div className="mt-6 grid gap-6 lg:grid-cols-[13rem_minmax(0,1fr)] lg:gap-8">
      <nav aria-label="Admin sections" className="flex gap-1 overflow-x-auto pb-1 lg:sticky lg:top-6 lg:flex-col lg:self-start lg:overflow-visible lg:pb-0">
        {sections.map(s => <NavLink key={s.id} to={`/admin/${s.id}`} className={({ isActive }) => cn('flex shrink-0 items-center gap-3 whitespace-nowrap rounded-lg px-3 py-2.5 text-sm font-medium transition-colors', isActive ? 'bg-primary/10 text-primary' : 'text-muted-foreground hover:bg-muted hover:text-foreground')}>
          <s.icon className="h-4 w-4 shrink-0" aria-hidden="true" /><span className="flex-1">{s.label}</span>
          {s.id === 'disputes' && Boolean(disputedCount) && <span className="rounded-full bg-destructive px-2 py-0.5 text-xs font-semibold text-destructive-foreground" aria-label={`${disputedCount} open`}>{disputedCount}</span>}
        </NavLink>)}
      </nav>
      <div key={active.id} className="min-w-0">{content[active.id]}</div>
    </div>
  </section></main>;
}
