import { professionalWording } from "@/lib/member-wording";
import { useCallback, useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { AppHeader } from '@/components/app/AppHeader';
import { ManageWhopAccountButton } from '@/components/app/ManageWhopAccountButton';
import { WithdrawalAvailabilityNotice } from '@/components/app/WithdrawalAvailabilityNotice';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { useConnectingFlags } from '@/hooks/use-connecting';
import { ArrowLeft, ArrowUpRight, LoaderCircle, RefreshCw, Wallet as WalletIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { CurrencyInput } from '@/components/ui/currency-input';
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { useAuth } from '@/contexts/auth-context';
import { supabase } from '@/integrations/supabase/client';
import type { Tables } from '@/integrations/supabase/types';
import { money } from '@/lib/currency';
import { timestamp } from '@/lib/disputes';
import { MIN_WITHDRAWAL, PAYOUT_PREFERENCES, payoutLabel, withdrawalSchema } from '@/lib/wallet';
import { payoutStatusLabel } from '@/lib/payouts';
import { toast } from '@/hooks/use-toast';
import { serverReason } from '@/lib/function-error';
import { withdrawalDateMessage, type WithdrawalAvailability } from '@/lib/withdrawal-availability';
import { FALLBACK_REFRESH_MS } from '@/lib/refresh';

export default function Wallet() {
 const { user, role, loading: authLoading } = useAuth();
 const [balance, setBalance] = useState(0);
 const [preference, setPreference] = useState('weekly');
 const [savedPreference, setSavedPreference] = useState('weekly');
 const [requests, setRequests] = useState<Tables<'payout_requests'>[]>([]);
 const [earnings, setEarnings] = useState<(Tables<'earnings_ledger'> & { extraCharge?: boolean })[]>([]);
 const [taskTitles, setTaskTitles] = useState<Record<string, string>>({});
 const [amount, setAmount] = useState('');
 const [page, setPage] = useState(0);
 const [total, setTotal] = useState(0);
 const [busy, setBusy] = useState(false);
 const [loading, setLoading] = useState(true);
 const [error, setError] = useState('');
 const navigate = useNavigate();
 const connecting = useConnectingFlags().enabled;
 const availability = useQuery({
  queryKey: ['withdrawal-availability', user?.id, balance],
  enabled: !!user && role === 'worker' && !loading && balance > 0,
  queryFn: async () => {
   const result = await supabase.functions.invoke('withdraw-funds', { body: { action: 'availability' } });
   if (result.error) throw new Error(await serverReason(result.error) ?? 'Withdrawal availability could not be checked. Refresh to try again.');
   return result.data as WithdrawalAvailability;
  },
  staleTime: FALLBACK_REFRESH_MS,
  refetchInterval: query => query.state.data?.state === 'settling' ? FALLBACK_REFRESH_MS : false,
  retry: false,
 });
 const load = useCallback(async () => {
  if (!user || role !== 'worker') return;
  setLoading(true); setError('');
  const [profile, history, credits, extras] = await Promise.all([
   supabase.from('profiles').select('wallet_balance,payout_preference').eq('user_id', user.id).single(),
   supabase.from('payout_requests').select('*', { count: 'exact' }).eq('financial_environment', 'live').eq('worker_id', user.id).order('requested_at', { ascending: false }).order('id').range(page * 25, page * 25 + 24),
   supabase.from('earnings_ledger').select('*').eq('financial_environment', 'live').eq('worker_id', user.id).order('created_at', { ascending: false }).limit(10),
   supabase.from('task_extra_charge_payments').select('*').eq('financial_environment', 'live').eq('worker_id', user.id).not('credited_at', 'is', null).order('credited_at', { ascending: false }).limit(10),
  ]);
  if (profile.error || history.error || credits.error || extras.error) setError('Your wallet could not be loaded. Please try again.');
  else { setBalance(Number(profile.data.wallet_balance)); setPreference(profile.data.payout_preference); setSavedPreference(profile.data.payout_preference); setRequests(history.data ?? []); setTotal(history.count ?? 0);
   const merged = [...(credits.data ?? []), ...(extras.data ?? []).map(p => ({ id: p.charge_id, task_id: p.task_id, worker_id: p.worker_id, amount: Number(p.gross_amount) - Number(p.worker_fee), type: 'credit', created_at: p.credited_at!, financial_environment: p.financial_environment, gross_amount: p.gross_amount, commission_amount: p.worker_fee, client_fee_amount: p.client_fee, client_total_amount: p.total_amount, extraCharge: true }))].sort((a,b) => Date.parse(b.created_at) - Date.parse(a.created_at)).slice(0,10);
   setEarnings(merged);
   // Earnings show the task's name; the worker can read the tasks they completed.
   const ids = [...new Set(merged.map(e => e.task_id))];
   if (ids.length) { const { data: named } = await supabase.from('tasks').select('id,title').in('id', ids); setTaskTitles(Object.fromEntries((named ?? []).map(t => [t.id, t.title]))); }
  }
  setLoading(false);
 }, [user, role, page]);
 useEffect(() => { void load(); }, [load]);
 const savePreference = async () => {
  setBusy(true); setError('');
  const result = await supabase.rpc('set_payout_preference', { _preference: preference });
  setBusy(false);
  if (result.error) setError(result.error.message);
  else { setSavedPreference(preference); toast({ title: 'Payout preference saved' }); }
 };
 const withdraw = async (event: React.FormEvent) => {
  event.preventDefault();
  const parsed = withdrawalSchema(balance).safeParse(amount);
  if (!parsed.success) { setError(parsed.error.issues[0]?.message ?? 'Check the amount.'); return; }
  setBusy(true); setError('');
  const result = await supabase.functions.invoke('withdraw-funds', { body: { amount: parsed.data, app_origin: window.location.origin } });
  let body = result.data as { error?: string; available_at?: string; needs_payout_method?: boolean; url?: string; warning?: string; status?: string } | null;
  if (result.error && 'context' in result.error && result.error.context instanceof Response) body = await result.error.context.json().catch(() => null);
  setBusy(false);
  if (body?.needs_payout_method && body.url) { toast({ title: 'Add your bank account', description: 'Link a payout method on Whop, then come back to withdraw.' }); window.location.assign(body.url); return; }
  if (result.error || body?.error) { const message = withdrawalDateMessage(body?.available_at) ?? body?.error ?? 'Withdrawal could not be started. Please try again.'; toast({ variant: 'destructive', title: 'Withdrawal not started', description: message }); await load(); setError(message); void availability.refetch(); return; }
  setAmount(''); toast({ title: body?.status === 'review' ? 'Withdrawal under review' : 'Withdrawal started', description: body?.warning ?? `${money(parsed.data)} is on its way to your bank. Arrival depends on your bank's processing time.` });
  // The withdrawal already exists on the server; Connecting only shows it. If Connecting is off, the wallet stays as it was.
  if (connecting && user) { const { data: latest } = await supabase.from('payout_requests').select('id').eq('worker_id', user.id).order('requested_at', { ascending: false }).limit(1).maybeSingle(); if (latest) { navigate(`/connecting?view=withdrawal&transaction=${latest.id}`); return; } }
  if (page !== 0) setPage(0); else await load();
 };
 if (authLoading) return <main className="workspace-theme flex min-h-screen items-center justify-center bg-background text-foreground"><LoaderCircle className="h-6 w-6 animate-spin" aria-label="Loading wallet" /></main>;
 if (!user) return <Navigate to="/auth" replace />;
 if (role !== 'worker') return <Navigate to="/dashboard" replace />;
 return <main className="workspace-theme min-h-screen bg-background text-foreground"><AppHeader /><div className="container max-w-5xl px-4 py-8 sm:px-6 sm:py-10">
  <div className="flex flex-wrap items-center justify-between gap-4"><Button asChild variant="outline" size="sm"><Link to="/dashboard"><ArrowLeft />Back to dashboard</Link></Button><Button variant="outline" size="icon" aria-label="Refresh wallet" title="Refresh wallet" disabled={busy || loading} onClick={() => { void load(); void availability.refetch(); }}><RefreshCw className="h-4 w-4" /></Button></div>
  <h1 className="mt-8 flex items-center gap-3 text-3xl"><WalletIcon className="h-7 w-7 text-primary" />Professional Wallet</h1>
  <div className="mt-4"><ManageWhopAccountButton disabled={busy} /></div>
  {error && <p role="alert" className="mt-5 text-sm text-destructive">{professionalWording(error)}</p>}
  {loading ? <p role="status" className="py-10 text-muted-foreground">Loading wallet…</p> : <>
   <section className="mt-8 grid gap-8 border-y border-border py-8 sm:grid-cols-2"><div><h2 className="text-sm font-medium text-muted-foreground">Available balance</h2><p className="mt-3 text-4xl font-semibold tabular-nums">{money(balance)}</p><p className="mt-3 text-sm text-muted-foreground">Pending withdrawals are already deducted.</p>{balance > 0 && <WithdrawalAvailabilityNotice data={availability.data} loading={availability.isPending} error={availability.error?.message} />}</div><form onSubmit={withdraw} className="space-y-3"><Label htmlFor="withdrawal-amount">Withdrawal amount (USD)</Label><CurrencyInput id="withdrawal-amount" min={MIN_WITHDRAWAL} max={balance} required value={amount} onChange={e => setAmount(e.target.value)} disabled={busy || balance < MIN_WITHDRAWAL} placeholder="10.00" /><Button type="submit" disabled={busy || balance < MIN_WITHDRAWAL}><ArrowUpRight />{busy ? 'Starting…' : 'Withdraw to bank'}</Button><p className="text-xs text-muted-foreground">Minimum {money(MIN_WITHDRAWAL)}. Many banks accept only $10.00 or more. Sent automatically through Whop to your linked bank account, and Whop takes its payout fee from the amount.</p></form></section>
   <section className="border-b border-border py-8"><h2 className="text-xl font-semibold">Payout Preference</h2><RadioGroup value={preference} onValueChange={setPreference} disabled={busy} className="mt-5 grid gap-4 sm:grid-cols-3">{PAYOUT_PREFERENCES.map(p => <Label key={p.value} htmlFor={`payout-${p.value}`} className="flex cursor-pointer items-center gap-3 rounded-lg border border-border p-4 text-sm leading-5"><RadioGroupItem id={`payout-${p.value}`} value={p.value} />{p.label}</Label>)}</RadioGroup><Button className="mt-5" variant="outline" disabled={busy || preference === savedPreference} onClick={() => void savePreference()}>Save preference</Button></section>
   <section className="py-8"><h2 className="text-xl font-semibold">Withdrawal history</h2><div className="mt-5 divide-y divide-border border-y border-border">{!requests.length && <p className="py-6 text-muted-foreground">No withdrawals yet.</p>}{requests.map(r => <article key={r.id} className="flex flex-wrap items-center justify-between gap-3 py-5"><div><p className="font-semibold tabular-nums">{money(r.amount)}</p><p className="mt-1 text-sm text-muted-foreground">{timestamp(r.requested_at)} · {payoutLabel(r.payout_preference)}</p>{r.completed_at && <p className="mt-1 text-sm text-muted-foreground">Paid {timestamp(r.completed_at)}</p>}{r.failure_reason && <p className="mt-1 text-sm text-muted-foreground">{r.failure_reason}</p>}</div><span className="flex items-center gap-3 text-sm font-medium">{connecting && <Link to={`/connecting?view=withdrawal&transaction=${r.id}`} className="text-primary underline-offset-4 hover:underline">Track</Link>}{payoutStatusLabel(r.status)}</span></article>)}</div>{total > 25 && <div className="mt-5 flex items-center justify-between"><Button variant="outline" disabled={page === 0} onClick={() => setPage(p => p - 1)}>Previous</Button><span>Page {page + 1}</span><Button variant="outline" disabled={(page + 1) * 25 >= total} onClick={() => setPage(p => p + 1)}>Next</Button></div>}</section>
   <section className="pb-8"><h2 className="text-xl font-semibold">Recent earnings</h2><div className="mt-5 divide-y divide-border border-y border-border">{!earnings.length && <p className="py-6 text-muted-foreground">No wallet earnings recorded yet.</p>}{earnings.map(e => <article key={e.id} className="flex flex-wrap items-center justify-between gap-3 py-4"><div className="min-w-0"><p className="break-words text-sm font-medium">{taskTitles[e.task_id] ?? "Completed task"}{e.extraCharge ? " · Extra work" : e.type==='hourly_completion_bonus' ? " · Completion bonus" : e.type==='hourly_completion_work' ? " · Approved hourly work" : ""}</p><p className="mt-1 text-sm text-muted-foreground">{timestamp(e.created_at)}</p>{e.gross_amount !== null && e.commission_amount !== null && <p className="mt-1 text-sm text-muted-foreground">Task price {money(e.gross_amount)} · Professional fee {money(e.commission_amount)}</p>}</div><span className="flex items-center gap-3">{connecting && !e.extraCharge && <Link to={`/connecting?view=earnings&transaction=${e.id}`} className="text-sm font-medium text-primary underline-offset-4 hover:underline">View on globe</Link>}<span className="font-semibold tabular-nums">+{money(e.amount)}</span></span></article>)}</div></section>
  </>}
 </div></main>;
}
