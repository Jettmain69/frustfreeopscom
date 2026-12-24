import {describe,it,expect} from 'vitest';
import {hourlyState,hourlyExtraBudget,type HourlyView} from './hourly-workflow';
const view=(status:string)=>({task:{status,deadline:'2026-01-01T00:00:00Z'},sessions:[],assignment:{pause_reason:null}} as HourlyView);
describe('hourly workflow display rules',()=>{
 it('submitted and resolved work is never overdue after its delivery date',()=>{expect(hourlyState(view('locked'))).toBe('Overdue');expect(hourlyState(view('submitted'))).toBe('Submitted');expect(hourlyState(view('resolved'))).toBe('Completed');});
 it('a $60 replacement with $45 available requires exactly $15 more',()=>{expect(hourlyExtraBudget(45,30,2)).toBe(15);expect(hourlyExtraBudget(60,30,2)).toBe(0);});
});
