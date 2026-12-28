import { describe,expect,it } from 'vitest';
import { settlementEvidenceError, type SettlementQuote } from '../../supabase/functions/_shared/dispute-settlement';
const q={task_id:'task',title:'Project',task_status:'resolved',resolution_id:'decision',worker_id:'worker',payment_reference:'whop:pay_One',funded:108,worker_gross:60,worker_net:55.2,worker_fee:4.8,previous_gross:0,previous_net:0,credit_delta:55.2,client_refund:40,previous_refunds:0,refund_delta:40,withdrawn_or_reserved:0,wallet:0,money_enabled:false} satisfies SettlementQuote;
const payment={id:'pay_One',account_id:'biz_platform',currency:'usd',status:'paid',total:{amount:'108.00'},refunded_amount:{amount:'0.00'},settlement_time_at:'2026-01-01T00:00:00Z',holds:[],refundable:true};
const account={id:'biz_platform',status:'active',payouts_enabled:true,capabilities:{transfer:'active'},balances:[{symbol:'USD',breakdown:{available:'200'}}]};
const check=(quote=q,p=payment,refunds:Record<string,unknown>[]=[],liability=100)=>settlementEvidenceError(quote,p,refunds,account,'biz_platform',liability);
describe('Finance settlement evidence',()=>{
 it('verifies a $60 gross award, $4.80 fee and $40 refund against $108 funding',()=>expect(check()).toBeNull());
 it('protects existing liabilities rather than spending unrelated workers funds',()=>expect(check(q,payment,[],150)).toContain('enough settled'));
 it('blocks uncertain or unsettled provider funding',()=>{expect(check(q,{...payment,status:'pending'})).not.toBeNull();expect(check(q,{...payment,holds:[{}] as never[]})).not.toBeNull();});
 it('blocks over-released or withdrawn awards rather than silently debiting workers',()=>expect(check({...q,previous_net:94,previous_gross:100,credit_delta:-38.8,withdrawn_or_reserved:94})).toContain('recovery'));
 it('accounts for previously completed refunds and rejects mismatched provider totals',()=>{const changed={...q,previous_refunds:20,refund_delta:20};expect(check(changed,{...payment,refunded_amount:{amount:'20.00'}},[{payment_id:'pay_One',status:'succeeded',amount:20}])).toBeNull();expect(check(changed,payment,[])).toContain('do not match');});
 it('keeps pending refunds and unavailable funding held',()=>{expect(check(q,payment,[{payment_id:'pay_One',status:'pending',amount:40}])).toContain('uncertain');expect(check({...q,funded:100})).toContain('does not match');});
});
