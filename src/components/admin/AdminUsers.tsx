import { memberRoleLabel } from "@/lib/member-wording";
import { Link } from "react-router-dom";
import { useEffect, useState } from 'react';
import { Lock, Download, RefreshCw, Star } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { supabase } from '@/integrations/supabase/client';
import { toast } from '@/hooks/use-toast';
import { teamRoleLabel, usersCsv, deliverUsersCsv } from '@/lib/admin-users';
import type { UserDirectory } from '@/lib/admin-users';
import { Switch } from '@/components/ui/switch';
import { Badge } from '@/components/ui/badge';
import { AccessButton } from './AccessButton';
import { BanAccountButton } from './BanAccountButton';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';

export function AdminUsers({ currentUserId }: { currentUserId: string }) {
  const [search, setSearch] = useState('');
  const [main, setMain] = useState('all');
  const [plan, setPlan] = useState('all');
  const [status, setStatus] = useState('all');
  const [role, setRole] = useState('all');
  const [verification, setVerification] = useState('all');
  const [sort, setSort] = useState('newest');
  const [page, setPage] = useState(0);
  const [data, setData] = useState<UserDirectory | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [reload, setReload] = useState(0);
  const [csv, setCsv] = useState<Blob | null>(null);
  const [exportError, setExportError] = useState('');
  const [planChange, setPlanChange] = useState<{ id: string; email: string; plan: 'free' | 'pro' } | null>(null);

  useEffect(() => {
    let active = true;
    setData(null); setError('');
    void supabase.rpc('member_directory', { _main: main, _plan: plan, _status: status, _search: search, _role: role, _verification: verification, _sort: sort, _page: page }).then(({ data: d, error: e }) => {
      if (!active) return;
      if (e) { setError('Users could not be loaded.'); return; }
      const result = d as unknown as UserDirectory;
      setData(result);
    });
    return () => { active = false; };
  }, [search, main, plan, status, role, verification, sort, page, reload]);

  useEffect(() => {
    let active = true;
    setCsv(null); setExportError('');
    void supabase.rpc('member_directory', { _main: main, _plan: plan, _status: status, _search: search, _role: role, _verification: verification, _sort: sort, _export: true }).then(({ data: d, error: e }) => {
      if (!active) return;
      if (e) { setExportError('CSV could not be prepared. Refresh to retry.'); return; }
      setCsv(new Blob([usersCsv((d as unknown as UserDirectory).users)], { type: 'text/csv;charset=utf-8' }));
    });
    return () => { active = false; };
  }, [search, main, plan, status, role, verification, sort, reload]);

  const run = async (id: string, call: PromiseLike<{ error: { message: string } | null }>, done: string) => {
    setBusy(id);
    const { error: e } = await call;
    setBusy(null);
    if (e) { toast({ variant: 'destructive', title: 'Change failed', description: e.message }); return; }
    toast({ title: done }); setReload(n => n + 1);
  };
  const filter = (setter: (value: string) => void, value: string) => { setData(null); setCsv(null); setter(value); setPage(0); };

  return <section className="space-y-5 pt-5" aria-labelledby="users-heading">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div><h2 id="users-heading" className="text-xl font-semibold">Users</h2><p className="mt-1 text-sm text-muted-foreground">{data ? `${data.total} matching accounts` : 'Loading accounts…'}</p></div>
      <div className="flex items-center gap-2">
        <Button variant="outline" disabled={!csv || !data} onClick={() => { if (csv) void deliverUsersCsv(csv, `frustfreeops-users-${new Date().toISOString().slice(0, 10)}.csv`).catch(() => toast({ variant: 'destructive', title: 'Export failed. Please try again.' })); }}><Download className="h-4 w-4" />Export to CSV</Button>
        <Button size="icon" variant="outline" aria-label="Refresh users" title="Refresh users" onClick={() => { setCsv(null); setReload(n => n + 1); }}><RefreshCw className="h-4 w-4" /></Button>
      </div>
    </div>
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      <div className="space-y-2"><Label htmlFor="users-search">Search</Label><Input id="users-search" placeholder="Name or email" value={search} onChange={e => filter(setSearch, e.target.value)} /></div>
      <div className="space-y-2"><Label htmlFor="users-role">Current View</Label><Select value={role} onValueChange={v => filter(setRole, v)}><SelectTrigger id="users-role"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">All roles</SelectItem><SelectItem value="client">Client</SelectItem><SelectItem value="worker">Professional</SelectItem></SelectContent></Select></div>
      <div className="space-y-2"><Label htmlFor="users-verification">Verification status</Label><Select value={verification} onValueChange={v => filter(setVerification, v)}><SelectTrigger id="users-verification"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">All statuses</SelectItem>{['unverified', 'pending', 'verified'].map(v => <SelectItem key={v} value={v}>{teamRoleLabel(v)}</SelectItem>)}</SelectContent></Select></div>
      {([
        ['Main Role', main, setMain, ['client', 'worker', 'review']],
        ['Subscription', plan, setPlan, ['free', 'pro']],
        ['Account Status', status, setStatus, ['active', 'suspended', 'banned', 'deactivated']],
      ] as const).map(([title, value, setter, options]) => <label className="space-y-2 text-sm" key={title}>{title}
        <select className="block w-full rounded-md border bg-background p-2 capitalize" value={value} onChange={e => filter(setter, e.target.value)}>
          {['all', ...options].map(o => <option key={o} value={o}>{memberRoleLabel(o)}</option>)}
        </select></label>)}
      <div className="space-y-2"><Label htmlFor="users-sort">Sort by</Label><Select value={sort} onValueChange={v => filter(setSort, v)}><SelectTrigger id="users-sort"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="newest">Newest signup</SelectItem><SelectItem value="oldest">Oldest signup</SelectItem><SelectItem value="role">Role</SelectItem><SelectItem value="verification">Verification status</SelectItem><SelectItem value="rating">Highest rating</SelectItem></SelectContent></Select></div>
    </div>
    {(error || exportError) && <p role="alert" className="text-sm text-destructive">{error || exportError}</p>}
    <div className="overflow-x-auto border-y border-border">
      <table className="w-full text-left text-sm">
        <thead className="bg-muted/50 text-xs text-muted-foreground"><tr>{['Account', 'Main Role', 'Current View', 'Account Status', 'Founding Member', 'Last Active', 'Verification', 'Rating', 'Signup date (UTC)', 'Team role', 'Subscription', 'Payment method', 'Access'].map(h => <th key={h} className="whitespace-nowrap px-3 py-3 font-medium">{h}{h === 'Main Role' && <span tabIndex={0} title="This is the original role selected when the account was created. It cannot be changed by switching views."><Lock className="ml-1 inline h-3 w-3" /></span>}</th>)}</tr></thead>
        <tbody className="divide-y divide-border">
          {!data ? <tr><td colSpan={13} className="px-3 py-8 text-muted-foreground">{error ? 'Unable to load users.' : 'Loading users…'}</td></tr> : !data.users.length && <tr><td colSpan={13} className="px-3 py-8 text-muted-foreground">No users match these filters.</td></tr>}
          {data?.users.map(u => <tr key={u.user_id}>
            <td className="min-w-48 max-w-72 px-3 py-4"><p className="break-words font-medium">{u.name || 'No name provided'}</p><p className="mt-1 break-all text-xs text-muted-foreground">{u.email}</p>{u.user_id !== currentUserId && <Link to={`/messages?member=${u.user_id}`} className="mt-1 inline-block text-xs font-medium text-primary hover:underline">Message</Link>}</td>
            <td className="px-3 capitalize">{memberRoleLabel(u.main_role, 'Needs review')}</td>
            <td className="px-3 capitalize">{memberRoleLabel(u.role, '—')}</td>
            <td className="px-3 capitalize">{u.account_status}</td>
            <td className="px-3">{u.membership_code ?? '—'}</td>
            <td className="px-3">{u.last_seen_at ? new Date(u.last_seen_at).toLocaleString() : '—'}</td>
            <td className="whitespace-nowrap px-3 py-4"><span className={u.verification_status === 'verified' ? 'text-primary font-medium' : 'text-muted-foreground'}>{teamRoleLabel(u.verification_status)}</span></td>
            <td className="px-3 py-4"><span className="inline-flex items-center gap-1 tabular-nums"><Star className="h-3 w-3 text-primary" />{Number(u.rating_avg).toFixed(1)}</span></td>
            <td className="whitespace-nowrap px-3 py-4 text-muted-foreground">{new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeZone: 'UTC' }).format(new Date(u.created_at))}</td>
            <td className="px-3">{u.team_role ? teamRoleLabel(u.team_role) : '—'}</td>
            <td className="px-3 py-4">{data.can_manage_team ? <Select value={u.plan ?? 'free'} disabled={busy !== null} onValueChange={v => setPlanChange({ id: u.user_id, email: u.email, plan: v as 'free' | 'pro' })}><SelectTrigger className="w-24" aria-label={`Plan for ${u.email}`}><SelectValue /></SelectTrigger><SelectContent><SelectItem value="free">Free</SelectItem><SelectItem value="pro">Pro</SelectItem></SelectContent></Select> : <span>{u.plan === 'pro' ? 'Pro' : 'Free'}</span>}</td>
            <td className="px-3 py-4">{u.role === 'client' ? data.can_manage_team ? <label className="inline-flex items-center gap-2 whitespace-nowrap text-xs"><Switch checked={Boolean(u.payment_method_on_file)} disabled={busy !== null} aria-label={`Payment method on file for ${u.email}`} onCheckedChange={v => void run(u.user_id, supabase.rpc('admin_set_payment_method', { _user_id: u.user_id, _on_file: v }), 'Payment method status updated')} />{u.payment_method_on_file ? 'On file' : 'None'}</label> : <span>{u.payment_method_on_file ? 'On file' : 'None'}</span> : <span className="text-muted-foreground">—</span>}</td>
            <td className="whitespace-nowrap px-3 py-4">{u.user_id === currentUserId ? <span className="text-muted-foreground">You</span> : <div className="flex items-center gap-2">{u.banned_at ? <Badge variant="destructive" title={u.banned_reason ?? undefined}>Banned</Badge> : u.access_revoked && <Badge variant="destructive">Revoked</Badge>}{data.can_manage_team && <><AccessButton userId={u.user_id} label={u.email} revoked={Boolean(u.access_revoked)} disabled={busy !== null} onDone={() => setReload(n => n + 1)} />{!u.banned_at && <BanAccountButton userId={u.user_id} label={u.email} disabled={busy !== null} onDone={() => setReload(n => n + 1)} />}</>}</div>}</td>
          </tr>)}
        </tbody>
      </table>
    </div>
    {(data?.total ?? 0) > 25 && <div className="flex items-center justify-between gap-3"><Button variant="outline" disabled={page === 0} onClick={() => setPage(p => p - 1)}>Previous</Button><span className="text-sm text-muted-foreground">Page {page + 1} of {Math.ceil((data?.total ?? 0) / 25)}</span><Button variant="outline" disabled={(page + 1) * 25 >= (data?.total ?? 0)} onClick={() => setPage(p => p + 1)}>Next</Button></div>}
    <Dialog open={planChange !== null} onOpenChange={open => { if (!open && !busy) setPlanChange(null); }}><DialogContent className="workspace-theme border-border bg-card text-card-foreground"><DialogHeader><DialogTitle>{planChange?.plan === 'pro' ? 'Confirm paid Pro access' : 'Change to Free'}</DialogTitle><DialogDescription className="break-words">{planChange?.plan === 'pro' ? `Only activate Pro after confirming the $97/month Whop payment for ${planChange.email}.` : `Remove Pro access for ${planChange?.email}?`}</DialogDescription></DialogHeader><div className="flex flex-wrap gap-3"><Button disabled={busy !== null} onClick={async () => { if (!planChange) return; await run(planChange.id, supabase.rpc('admin_set_plan', { _user_id: planChange.id, _plan: planChange.plan }), 'Plan updated'); setPlanChange(null); }}>{planChange?.plan === 'pro' ? 'Payment confirmed · Activate Pro' : 'Change to Free'}</Button><Button variant="outline" disabled={busy !== null} onClick={() => setPlanChange(null)}>Cancel</Button></div></DialogContent></Dialog>
  </section>;
}
