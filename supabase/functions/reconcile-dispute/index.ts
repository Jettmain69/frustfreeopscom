import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { createClient } from 'npm:@supabase/supabase-js@2';
import { z } from 'npm:zod@3';
import { sessionAccessError } from '../_shared/session-access.ts';
import { liveMoneyError } from '../_shared/whop-live.ts';
import { whop, whopKey } from '../_shared/whop-payouts.ts';
import { whopRequest, issueOrFindRefund, findRefund, refundMatches, type RefundRequest } from '../_shared/whop-refunds.ts';
import { paymentClearanceError, platformBalanceError } from '../_shared/whop-clearance.ts';
import { settlementEvidenceError, type SettlementQuote } from '../_shared/dispute-settlement.ts';
const Body=z.object({task_id:z.string().uuid(),action:z.enum(['inspect','execute','resume']),note:z.string().trim().min(30).max(500).optional()});
const json=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:{...corsHeaders,'Content-Type':'application/json'}});
Deno.serve(async req=>{
 if(req.method==='OPTIONS')return new Response('ok',{headers:corsHeaders});
 if(req.method!=='POST')return json({error:'Method not allowed'},405);
 const url=Deno.env.get('SUPABASE_URL'),anon=Deno.env.get('SUPABASE_ANON_KEY'),service=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
 const billing=Deno.env.get('WHOP_API_KEY'),payout=whopKey(),company=Deno.env.get('WHOP_COMPANY_ID');
 if(!url||!anon||!service||!billing||!payout||!company)return json({error:'Financial reconciliation is not configured.'},503);
 const auth=req.headers.get('Authorization');if(!auth?.startsWith('Bearer '))return json({error:'Sign in to Finance.'},401);
 const client=createClient(url,anon,{global:{headers:{Authorization:auth}}});
 const {data:claims,error:authError}=await client.auth.getClaims(auth.slice(7));
 if(authError||!claims?.claims?.sub||await sessionAccessError(client))return json({error:'An active assured session is required.'},401);
 const {data:finance,error:roleError}=await client.rpc('is_finance_admin');if(roleError||!finance)return json({error:'Financial administrators only.'},403);
 const parsed=Body.safeParse(await req.json().catch(()=>null));if(!parsed.success)return json({error:'A valid task and reconciliation action are required.'},400);
 const admin=createClient(url,service);
 try{
  if(parsed.data.action==='resume'){
   const locked=await liveMoneyError(admin);if(locked)return json({error:locked},503);
   if(!parsed.data.note)return json({error:'A permanent reconciliation note is required.'},400);
   const {data:existing,error:lookupError}=await admin.from('dispute_settlements').select('id').eq('task_id',parsed.data.task_id).eq('state','processing').maybeSingle();if(lookupError||!existing)return json({error:'No processing settlement was found.'},409);
   const {data:s,error:resumeError}=await client.rpc('authorize_dispute_settlement_resume',{_id:existing.id,_note:parsed.data.note});if(resumeError||!s)return json({error:resumeError?.message??'Fresh financial step-up is required.'},409);
   let reference:string|null=null;
   if(Number(s.refund_delta)>0){
    const request:RefundRequest={id:s.refund_id,payment_id:s.payment_id,amount:s.refund_delta,status:'processing'};
    // Recovery is lookup-only, even after approval expires or provider idempotency keys expire.
    const refund=await findRefund(billing,request,fetch);
    if(!refund||refund.status!=='succeeded'||!refundMatches(refund,request))return json({pending:true,finding:'Refund outcome is still unconfirmed. No replacement refund was sent.'});
    reference=refund.id;const {error}=await admin.rpc('confirm_dispute_refund_internal',{_id:s.id,_reference:reference});if(error)return json({error:'Confirmed refund requires ledger reconciliation.'},503);
   }
   const [payment,refunds,account,q,liability]=await Promise.all([whopRequest(billing,`/payments/${s.payment_id}`),whopRequest(billing,`/refunds?payment_id=${s.payment_id}&first=100`),whop(`/accounts/${company}`,payout),admin.rpc('dispute_settlement_quote',{_task_id:s.task_id}),admin.rpc('settlement_funding_liability',{_task_id:parsed.data.task_id})]);
   if(q.error||liability.error||!Array.isArray(refunds.data)||refunds.page_info?.has_next_page)return json({error:'Complete provider evidence requires manual review.'},409);
   const blocked=settlementEvidenceError(q.data as SettlementQuote,payment,refunds.data,account,company,Number(liability.data));if(blocked)return json({error:blocked},409);
   const available=account.balances?.find((b:{symbol?:string})=>b.symbol?.toUpperCase()==='USD')?.breakdown?.available;
   const {error}=await admin.rpc('finish_dispute_settlement_checked',{_id:s.id,_refund_reference:reference,_available_usd:Number(available)});return error?json({error:'Final ledger reconciliation remains held.'},409):json({settled:true});
  }
  const {data:q,error:quoteError}=await admin.rpc('dispute_settlement_quote',{_task_id:parsed.data.task_id});if(quoteError||!q)return json({error:'A live fixed-price project is required.'},409);
  const quote=q as SettlementQuote;
  if(!/^whop:pay_[A-Za-z0-9]+$/.test(quote.payment_reference??''))return json({error:'Original production funding must be verified.'},409);
  const paymentId=quote.payment_reference.slice(5);
  const [payment,refundList,account,liability]=await Promise.all([whopRequest(billing,`/payments/${paymentId}`),whopRequest(billing,`/refunds?payment_id=${paymentId}&first=100`),whop(`/accounts/${company}`,payout),admin.rpc('settlement_funding_liability',{_task_id:parsed.data.task_id})]);
  if(liability.error||!Array.isArray(refundList.data)||refundList.page_info?.has_next_page)return json({error:'Complete provider refunds and liabilities require manual review.'},409);
  const blocked=settlementEvidenceError(quote,payment,refundList.data,account,company,Number(liability.data));
  const evidence={quote,eligible:!blocked,finding:blocked??'Authoritative funding, refunds and available balances match.',payment_id:paymentId,provider_refunds:refundList.data.map((r:Record<string,unknown>)=>({id:r.id,status:r.status,amount:r.amount}))};
  if(parsed.data.action==='inspect')return json(evidence);
  const locked=await liveMoneyError(admin);if(locked)return json({error:locked},503);
  if(blocked)return json({error:blocked},409);
  if(!parsed.data.note)return json({error:'A permanent evidence note is required.'},400);
  const {data:sid,error:approvalError}=await client.rpc('approve_dispute_settlement',{_task_id:quote.task_id,_note:parsed.data.note});if(approvalError)return json({error:approvalError.message},409);
  const {data:s,error:beginError}=await admin.rpc('begin_dispute_settlement_internal',{_id:sid,_actor:claims.claims.sub});if(beginError||!s)return json({error:'Settlement requires fresh Finance approval or reconciliation.'},409);
  if(s.state==='settled')return json({settled:true,duplicate:true});
  let reference:string|null=null;
  if(Number(s.refund_delta)>0){
   const request:RefundRequest={id:s.refund_id,payment_id:s.payment_id,amount:s.refund_delta,status:'processing'};
   // Persistent request and provider metadata prevent a repeated refund; never resend an unknown outcome.
   const {data:history,error:historyError}=await admin.from('dispute_settlement_events').select('id').eq('settlement_id',s.id).eq('state','refund_attempted');if(historyError)return json({error:'Refund audit history could not be checked.'},503);
   let refund;
   if(history?.length)refund=await findRefund(billing,request,fetch);
   else{
    const {error:attemptError}=await admin.rpc('claim_dispute_refund_attempt',{_id:s.id});if(attemptError)return json({error:'Refund was already attempted; inspect its provider outcome.'},409);
    refund=await issueOrFindRefund(billing,company,request);
   }
   if(!refund||refund.status!=='succeeded'||!refundMatches(refund,request))return json({pending:true,finding:'Refund outcome is not confirmed. Funds remain held; no replacement refund is sent.'});
   reference=refund.id;
   const {error}=await admin.rpc('confirm_dispute_refund_internal',{_id:s.id,_reference:reference});if(error)return json({error:'Confirmed refund requires ledger reconciliation.'},503);
  }
  const gate=await liveMoneyError(admin);if(gate)return json({error:gate},503);
  const [latestPayment,latestAccount,currentLiability]=await Promise.all([whopRequest(billing,`/payments/${paymentId}`),whop(`/accounts/${company}`,payout),admin.rpc('settlement_funding_liability',{_task_id:parsed.data.task_id})]);
  if(currentLiability.error||paymentClearanceError(latestPayment,company)||platformBalanceError(latestAccount,company,Number(currentLiability.data)+Number(s.credit_delta)))return json({error:'Provider eligibility or liabilities changed. Funds remain held.'},409);
  const available=latestAccount.balances?.find((b:{symbol?:string})=>b.symbol?.toUpperCase()==='USD')?.breakdown?.available;
  const {error:finishError}=await admin.rpc('finish_dispute_settlement_checked',{_id:s.id,_refund_reference:reference,_available_usd:Number(available)});
  return finishError?json({error:'Funds remain held pending final ledger reconciliation.'},409):json({settled:true});
 }catch{return json({error:'Authoritative provider verification failed. Funds remain held; no replacement transaction is issued.'},503);}
});
