import { describe, expect, it } from 'vitest';
import { taskConfigurationSchema, filterSpending, spendingStats, spendingReportCsv, periodDifference, activityStatusLabel, type SpendingRecord } from './client-tools';
import { noPickDrafts, NO_PICK_DRAFT_TAG } from './client-tools';
const fixed={title:'Banner',description:'Create a banner',category:'Design',pricing_type:'fixed',fixed_price:'100',hourly_rate:'',max_hours:'',deadline:'2027-01-01T12:00',tags:['Design'],urgent:false};
describe('reusable task configuration',()=>{
  it('never copies authorization, transactions, reserved funds or worker assignments',()=>{const parsed=taskConfigurationSchema.parse({...fixed,cardAuthorized:true,payment_reference:'whop:pay_old',reserved_funds:100,locked_by:'worker',preferredWorkerId:'worker',sourceDraftId:'old'});expect(Object.keys(parsed).sort()).toEqual(['category','deadline','description','fixed_price','hourly_rate','max_hours','pricing_type','tags','title','urgent'].sort());});
  it('keeps fixed pricing at least $5 with no upper ceiling',()=>{expect(taskConfigurationSchema.safeParse({...fixed,fixed_price:'4.99'}).success).toBe(false);expect(taskConfigurationSchema.safeParse({...fixed,fixed_price:'5'}).success).toBe(true);expect(taskConfigurationSchema.safeParse({...fixed,fixed_price:'40000'}).success).toBe(true);});
  it('allows more than 24 billable hours and preserves hourly deadlines',()=>{const hourly={...fixed,pricing_type:'hourly',hourly_rate:'4',max_hours:'24'};expect(taskConfigurationSchema.parse(hourly).deadline).toBe(fixed.deadline);expect(taskConfigurationSchema.parse(hourly).urgent).toBe(true);expect(taskConfigurationSchema.safeParse({...hourly,max_hours:'24.01'}).success).toBe(true);});
});
const records:SpendingRecord[]=[{id:'payment:1',task_id:'1',title:'Banner',category:'Design',pricing_type:'fixed',currency:'USD',at:'2026-12-01T12:00:00Z',amount:108,task_status:'approved',reference:'whop:pay_1'},{id:'refund:1',task_id:'1',title:'Banner',category:'Design',pricing_type:'fixed',currency:'USD',at:'2026-12-02T12:00:00Z',amount:-20,task_status:'approved',reference:'pay_1'},{id:'payment:2',task_id:'2',title:'Research',category:'Research',pricing_type:'hourly',currency:'USD',at:'2026-11-01T12:00:00Z',amount:50,task_status:'approved',reference:'whop:pay_2'},{id:'payment:3',task_id:'3',title:'Foreign',category:'Design',pricing_type:'fixed',currency:'EUR',at:'2026-12-01T12:00:00Z',amount:500,task_status:'approved',reference:'other'}];
describe('spending insights',()=>{
  it('combines date, category, pricing type and currency filters',()=>{const f=filterSpending(records,{from:'2026-12-01',to:'2026-12-31',category:'Design',type:'fixed',currency:'USD'});expect(f.map(r=>r.id)).toEqual(['payment:1','refund:1']);expect(spendingStats(f).total).toBe(88);});
  it('accounts for returned funds without counting a task twice',()=>{const stats=spendingStats(records.filter(r=>r.currency==='USD'));expect(stats.total).toBe(138);expect(stats.completed).toBe(2);expect(stats.averageCost).toBe(69);});
  it('does not invent a percentage with zero previous spending',()=>{expect(periodDifference(108,0)).toEqual({difference:108,percent:null});expect(periodDifference(150,100)).toEqual({difference:50,percent:50});});
  it('downloads the filtered totals, chart figures and transactions as a CSV report',()=>{
    const filters={from:'2026-12-01',to:'2026-12-31',category:'Design',type:'fixed',currency:'USD'};
    const filtered=filterSpending(records,filters);
    const csv=spendingReportCsv(filtered,filters,44,{label:'This Month vs Last Month',current:88,previous:50,difference:38,percent:76},new Date('2026-12-15T20:00:00Z'));
    expect(csv).toContain('"Total Actual Spending","88","USD"');expect(csv).toContain('"Average Monthly Spending","44","USD"');
    expect(csv).toContain('"Period Comparison","This Month vs Last Month"');expect(csv).toContain('"Difference (%)","76"');
    expect(csv).toContain('"2026-12","88","USD"');expect(csv).toContain('"Monthly Spending Trend"');expect(csv).toContain('"Fixed vs Hourly Spending"');
    expect(csv).toContain('"whop:pay_1"');expect(csv).toContain('"pay_1","-20","USD"');expect(csv).not.toContain('"Research"');expect(csv).not.toContain('"Foreign"');
  });
});

describe('activity status wording',()=>{
  it('never displays taken_down as a raw code or as successful',()=>{expect(activityStatusLabel('taken_down')).toBe('Taken down');expect(activityStatusLabel('disputed')).toBe('Disputed');});
});

describe('No pick drafts', () => {
  it('lists only unused drafts saved from expired hourly posts, under the owner\'s tag', () => {
    const drafts = [{ id: 'a', source_task_id: 't1', status: 'draft' }, { id: 'b', source_task_id: null, status: 'draft' }, { id: 'c', source_task_id: 't2', status: 'published' }];
    expect(noPickDrafts(drafts).map(d => d.id)).toEqual(['a']);
    expect(NO_PICK_DRAFT_TAG).toBe('No pick');
  });
});

import { transactionAmounts } from './client-tools';
describe('transaction details', () => {
  it('shows work, service fee and their total for a fixed-price task', () => { expect(transactionAmounts({ work: 50, fee: 4, received: null })).toEqual([{ label: 'Work', amount: 50 }, { label: 'Service fee', amount: 4 }, { label: 'Total', amount: 54 }]); });
  it('shows hours and rate for hourly work and the confirmed amount when one was recorded', () => { const rows = transactionAmounts({ work: 30, fee: 2.4, hourly_rate: 20, hours: 1.5, received: 32.4 }); expect(rows[0]).toEqual({ label: 'Work (1.5 h × 20/hr)', amount: 30 }); expect(rows.at(-1)).toEqual({ label: 'Amount received', amount: 32.4 }); expect(rows.find(r => r.label === 'Total')?.amount).toBe(32.4); });
  it('shows only the refund for a refund', () => { expect(transactionAmounts({ refund: 20 })).toEqual([{ label: 'Refund', amount: 20 }]); });
});
