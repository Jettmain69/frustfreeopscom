import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { FunctionsHttpError } from '@supabase/supabase-js';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { toast } from '@/hooks/use-toast';
import { money } from '@/lib/currency';
import { timestamp } from '@/lib/disputes';
import type { SettlementQuote } from '../../../supabase/functions/_shared/dispute-settlement';

type History = { active?: boolean; state?: string; reason?: string; note?: string; recorded_at?: string; created_at?: string; reviewed_by?: string; actor?: string; provider_reference?: string };
type Hold = { reference: string; active: boolean; scope: string; reason: string; task_id: string | null; title: string | null; task_status: string | null; settlement_status: string | null; quote: SettlementQuote | null; history: History[]; settlement_history: History[] };
type List = { holds: Hold[]; total: number; money_enabled: boolean; queued_events: number };
type Evidence = { eligible: boolean; finding: string; payment_id: string; provider_refunds: { id: string; status: string; amount: unknown }[] };

export function FinancialHolds() {
 const [params,setParams]=useSearchParams();const page=Math.max(0,Number(params.get('holds_page'))||0);
 const client=useQueryClient();const [evidence,setEvidence]=useState<Record<string,Evidence>>({});const [selected,setSelected]=useState<Hold|null>(null);const [note,setNote]=useState('');const [code,setCode]=useState('');
 const list=useQuery({queryKey:['financial-holds',page],queryFn:async()=>{const {data,error}=await supabase.rpc('admin_financial_holds',{_page:page});if(error)throw error;return data as unknown as List;}});
 const invoke=async(task_id:string,action:'inspect'|'execute'|'resume',note?:string)=>{const {data,error}=await supabase.functions.invoke('reconcile-dispute',{body:{task_id,action,note}});if(error){const body=error instanceof FunctionsHttpError?await error.context.json().catch(()=>null):null;throw new Error(body?.error??'Financial verification could not be completed. Funds remain held.');}return data;};
 const inspect=useMutation({mutationFn:async(h:Hold)=>({reference:h.reference,data:await invoke(h.task_id!,'inspect') as Evidence}),onSuccess:r=>setEvidence(old=>({...old,[r.reference]:r.data})),onError:(e:Error)=>toast({variant:'destructive',title:'Provider check failed',description:e.message})});
 const settle=useMutation({mutationFn:async()=>{if(!selected?.task_id)throw new Error('Select a disputed project.');const {data,error}=await supabase.auth.mfa.listFactors();if(error)throw error;const factor=data.totp.find(f=>f.status==='verified');if(!factor)throw new Error('Set up an authenticator in Settings before approving a financial settlement.');const verified=await supabase.auth.mfa.challengeAndVerify({factorId:factor.id,code:code.trim()});if(verified.error)throw verified.error;return await invoke(selected.task_id,selected.settlement_status==='processing'?'resume':'execute',note.trim());},onSuccess:r=>{toast({title:r.settled?'Financial settlement confirmed':'Settlement remains held',description:r.finding});setSelected(null);void client.invalidateQueries({queryKey:['financial-holds']});},onError:(e:Error)=>toast({variant:'destructive',title:'Settlement not completed',description:e.message})});
 const data=list.data;
 const field=(label:string,value:React.ReactNode)=><div key={label}><dt className="text-xs text-muted-foreground">{label}</dt><dd className="mt-1 break-all text-sm">{value??'—'}</dd></div>;
 const go=(next:number)=>setParams(prev=>{const p=new URLSearchParams(prev);p.set('holds_page',String(next));return p;},{replace:true});
 return <section className="space-y-5 pt-5">
  <div className="flex items-start justify-between gap-4"><div><h2 className="text-xl font-semibold">Financial holds &amp; dispute settlement</h2><p className="mt-2 text-sm text-muted-foreground">Internal decisions are not payments. Provider disputes stay separate, and funds remain held until funding, refunds and the professional's entitlement reconcile.</p></div><Button variant="outline" onClick={()=>void list.refetch()}>Refresh holds</Button></div>
  {data&&!data.money_enabled&&<p role="status" className="rounded-lg border border-primary/30 bg-primary/10 p-4 text-sm">Real money is paused. Provider inspection is read-only; refunds, credits and financial hold releases remain disabled.</p>}
  <p className="text-sm text-muted-foreground">Authenticated financial events awaiting individual manual review: {data?.queued_events??'—'}. Opening payments will not replay these events.</p>
  {list.isLoading&&<p role="status">Loading financial holds…</p>}
  {list.isError&&<p role="alert">Financial holds could not be loaded. <Button variant="outline" onClick={()=>void list.refetch()}>Retry</Button></p>}
  {data?.holds.length===0&&<p className="py-8 text-muted-foreground">No financial holds.</p>}
  {data?.holds.map(h=><article key={h.reference} className="space-y-4 rounded-lg border border-border bg-card p-5">
   <div className="flex flex-wrap items-start justify-between gap-3"><div><h3 className="font-semibold">{h.title??'Provider account review'}</h3><p className="mt-1 break-all font-mono text-xs text-muted-foreground">{h.reference}</p></div><Badge variant={h.active?'destructive':'outline'}>{h.active?'Active hold':'Reconciled'}</Badge></div>
   <p className="text-sm">{h.reason}</p>
   <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{field('Project status',h.task_status)}{field('Settlement status',h.settlement_status??'Not prepared')}{field('Hold scope',h.scope)}{h.quote&&<>
    {field('Original funding',money(h.quote.funded))}{field('Original client fee',money((h.quote as SettlementQuote & {client_fee:number}).client_fee??0))}{field('Previously released gross',money(h.quote.previous_gross))}{field('Previously released net',money(h.quote.previous_net))}{field('Professional gross allocation',h.quote.resolution_id?money(h.quote.worker_gross):'Decision required')}{field('Applicable professional fee',h.quote.resolution_id?money(h.quote.worker_fee):'—')}{field('Professional net entitlement',h.quote.resolution_id?money(h.quote.worker_net):'—')}{field('Outstanding professional credit',h.quote.resolution_id?money(h.quote.credit_delta):'—')}{field('Client refund entitlement',h.quote.resolution_id?money(h.quote.client_refund):'—')}{field('Previously completed refunds',money(h.quote.previous_refunds))}{field('Outstanding client refund',h.quote.resolution_id?money(h.quote.refund_delta):'—')}{field('Professional withdrawn or reserved total',money(h.quote.withdrawn_or_reserved))}{field('Payment reference',h.quote.payment_reference)}
   </>}</dl>
   {evidence[h.reference]&&<div role="status" className="rounded-md border border-border p-3 text-sm"><p>{evidence[h.reference].finding}</p><p className="mt-1 break-all">Provider payment: {evidence[h.reference].payment_id}</p>{evidence[h.reference].provider_refunds?.map(r=><p key={r.id}>{r.id} · {r.status}</p>)}</div>}
   {h.task_id&&h.quote&&<div className="flex flex-wrap gap-3"><Button variant="outline" disabled={inspect.isPending} onClick={()=>inspect.mutate(h)}>{inspect.isPending&&inspect.variables?.reference===h.reference?'Checking…':'Inspect funding with Whop'}</Button>{h.active&&<Button disabled={!data.money_enabled||(h.settlement_status!=='processing'&&!evidence[h.reference]?.eligible)||h.task_status!=='resolved'} onClick={()=>{setSelected(h);setNote('');setCode('');}}>{h.settlement_status==='processing'?'Resume reconciliation':'Approve financial settlement'}</Button>}</div>}
   <details><summary className="cursor-pointer text-sm text-muted-foreground">Permanent financial audit history</summary><ol className="mt-3 space-y-3">{[...h.history,...h.settlement_history].map((e,i)=><li key={i} className="border-l border-border pl-3 text-sm"><p>{e.reason??e.note}</p><p className="text-xs text-muted-foreground">{timestamp(e.recorded_at??e.created_at??'')}{e.reviewed_by||e.actor?` · ${e.reviewed_by??e.actor}`:''}{e.provider_reference?` · ${e.provider_reference}`:''}</p></li>)}</ol></details>
  </article>)}
  {(data?.total??0)>25&&<div className="flex justify-between"><Button variant="outline" disabled={page===0} onClick={()=>go(page-1)}>Previous</Button><span>Page {page+1}</span><Button variant="outline" disabled={(page+1)*25>=(data?.total??0)} onClick={()=>go(page+1)}>Next</Button></div>}
  <Dialog open={!!selected} onOpenChange={o=>{if(!o)setSelected(null);}}><DialogContent><DialogHeader><DialogTitle>Approve financial settlement</DialogTitle><DialogDescription>Confirm this project's outstanding differences only. A new authenticator verification is required. Unknown provider outcomes remain held.</DialogDescription></DialogHeader><form className="space-y-4" onSubmit={e=>{e.preventDefault();settle.mutate();}}><Label htmlFor="financial-note">Permanent reconciliation evidence</Label><Textarea id="financial-note" value={note} onChange={e=>setNote(e.target.value)} required minLength={30} maxLength={500}/><Label htmlFor="finance-code">Authenticator code</Label><Input id="finance-code" autoComplete="one-time-code" inputMode="numeric" value={code} onChange={e=>setCode(e.target.value)} required pattern="[0-9]{6}" maxLength={6}/><Button type="submit" disabled={settle.isPending||note.trim().length<30||code.length!==6}>{settle.isPending?'Verifying…':'Verify and approve'}</Button></form></DialogContent></Dialog>
 </section>;
}
