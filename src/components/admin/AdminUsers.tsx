import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { supabase } from '@/integrations/supabase/client';
import { toast } from '@/hooks/use-toast';
import type { AppRole } from '@/contexts/auth-context';
import { Switch } from '@/components/ui/switch';

type AdminUser = { user_id: string; name: string; email: string; role: AppRole | null; is_admin: boolean };

export function AdminUsers({ currentEmail }: { currentEmail: string }) {
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(0);
  const [data, setData] = useState<{ users: AdminUser[]; total: number } | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [reload, setReload] = useState(0);
  const [members, setMembers] = useState<Record<string, boolean>>({});
  const [membersReady, setMembersReady] = useState(false);

  useEffect(() => {
    let active = true;
    setMembersReady(false);
    void supabase.rpc('admin_user_list', { _search: search, _page: page }).then(async ({ data: d, error: e }) => {
      if (!active) return;
      if (e) setError('Users could not be loaded.'); else {
        const result = d as unknown as { users: AdminUser[]; total: number };
        setError(''); setData(result);
        if (!result.users.length) { setMembersReady(true); return; }
        const membership = await supabase.from('premium_memberships').select('*').in('user_id', result.users.map(u => u.user_id));
        if (!active) return;
        if (membership.error) { setError('Premium memberships could not be loaded.'); return; }
        setMembers(Object.fromEntries((membership.data ?? []).map(m => [m.user_id, m.active && (!m.expires_at || new Date(m.expires_at).getTime() > Date.now())])));
        setMembersReady(true);
      }
    });
    return () => { active = false; };
  }, [search, page, reload]);

  const run = async (id: string, call: PromiseLike<{ error: { message: string } | null }>, done: string) => {
    setBusy(id);
    const { error: e } = await call;
    setBusy(null);
    if (e) { toast({ variant: 'destructive', title: 'Change failed', description: e.message }); return; }
    toast({ title: done }); setReload(n => n + 1);
  };

  return <div className="space-y-4 pt-5">
    <h2 className="text-xl font-semibold">Users</h2>
    <Input placeholder="Search by name or email" value={search} onChange={e => { setSearch(e.target.value); setPage(0); }} className="max-w-sm" aria-label="Search users" />
    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    <div className="divide-y divide-border border-y border-border">
      {!data ? <p className="py-5 text-sm text-muted-foreground">Loading users…</p> : !data.users.length && <p className="py-5 text-sm text-muted-foreground">No users found.</p>}
      {data?.users.map(u => {
        const self = u.email.toLowerCase() === currentEmail.toLowerCase();
        return <div key={u.user_id} className="flex flex-wrap items-center justify-between gap-4 py-4 text-sm">
          <div className="min-w-0"><p className="break-words font-medium">{u.name}{u.is_admin && <span className="ml-2 rounded bg-primary/10 px-2 py-0.5 text-xs text-primary">Admin</span>}</p><p className="break-all text-muted-foreground">{u.email}</p></div>
          <div className="flex flex-wrap items-center gap-2">
            <label className="mr-2 flex items-center gap-2 text-xs"><Switch aria-label={`Premium membership for ${u.email}`} checked={Boolean(members[u.user_id])} disabled={busy !== null || !membersReady} onCheckedChange={active => void run(u.user_id, supabase.rpc('admin_set_premium_membership', { _user_id: u.user_id, _active: active }), active ? 'Premium access activated — no payment collected' : 'Premium access removed')} />Premium access</label>
            <Select value={u.role ?? ''} disabled={busy !== null} onValueChange={v => void run(u.user_id, supabase.rpc('admin_set_user_role', { _user_id: u.user_id, _role: v as AppRole }), 'Role updated')}>
              <SelectTrigger className="w-32" aria-label={`Role for ${u.email}`}><SelectValue placeholder="No role" /></SelectTrigger>
              <SelectContent><SelectItem value="client">Client</SelectItem><SelectItem value="worker">Worker</SelectItem></SelectContent>
            </Select>
            <Button size="sm" variant="outline" disabled={busy !== null || (self && u.is_admin)} onClick={() => void run(u.user_id, supabase.rpc('admin_set_admin', { _user_id: u.user_id, _make_admin: !u.is_admin }), u.is_admin ? 'Admin access removed' : 'Admin access granted')}>
              {u.is_admin ? 'Remove admin' : 'Make admin'}
            </Button>
          </div>
        </div>;
      })}
    </div>
    {(data?.total ?? 0) > 25 && <div className="flex items-center justify-between"><Button variant="outline" disabled={page === 0} onClick={() => setPage(p => p - 1)}>Previous</Button><span className="text-sm text-muted-foreground">Page {page + 1} of {Math.ceil((data?.total ?? 0) / 25)}</span><Button variant="outline" disabled={(page + 1) * 25 >= (data?.total ?? 0)} onClick={() => setPage(p => p + 1)}>Next</Button></div>}
  </div>;
}
