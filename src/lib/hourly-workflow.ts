import type { Tables } from '@/integrations/supabase/types';
export type HourlyClaim = Tables<'hourly_claims'>;
export type HourlyPayment = Tables<'hourly_payments'>;
export type HourlyView = {
 task: Tables<'tasks'>; assignment: Omit<Tables<'hourly_assignments'>,'project_id'>; now:string; seconds:number; cutoff:string|null;
 sessions: {started_at:string;ended_at:string|null}[]; extensions:Tables<'hourly_extensions'>[]; claim:HourlyClaim|null;
 payments:HourlyPayment[]; history:Tables<'hourly_history'>[]; budget:{original:number;authorised:number;approved:number;reserved:number;committed:number;listed:number;available:number}|null;
 work_files?:{path:string|null;name:string;url:string|null}[];restriction:string|null;incidents:Tables<'hourly_incidents'>[];
};
export const hourlyState = (v:HourlyView) => v.task.status==='assignment_ended'?'Assignment ended':v.task.status==='submitted'?'Submitted':['approved','resolved'].includes(v.task.status)?'Completed':v.task.status==='disputed'?'Disputed':v.task.deadline && new Date(v.task.deadline).getTime()<=Date.now()?'Overdue':v.sessions.some(e=>!e.ended_at)?'Working':v.assignment.pause_reason==='waiting_client'?'Waiting on client':v.assignment.pause_reason==='break'?'On break':v.assignment.pause_reason==='cap'?'At hour cap':'Ready to start';
export const claimState=(c:HourlyClaim)=>c.state==='worker'?'Waiting on professional':c.state==='client'?'Waiting on client':c.state==='admin'?'Awaiting admin review':c.approved===0?'Zero award recorded':'Decision recorded';
export const hourlyExtraBudget=(available:number,rate:number,hours:number)=>Math.max(0,Math.round((rate*hours-available)*100)/100);

export type HourlyCompletionQuote={eligible:boolean;claim_id:string;hours:number;rate:number;work:number;approved_work:number;bonus:number;assignment_cap:number;already_allocated:number;earnings:number;client_fee:number;total:number};
