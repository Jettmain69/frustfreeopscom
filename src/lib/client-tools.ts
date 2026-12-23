import { z } from 'zod';
import { TASK_CATEGORIES } from './tasks';
import { hourlyOfferError } from './hourly';

export const taskConfigurationSchema = z.object({
  title: z.string().trim().min(1).max(140), description: z.string().trim().min(1).max(5000), category: z.enum(TASK_CATEGORIES),
  pricing_type: z.enum(['fixed', 'hourly']), fixed_price: z.string().default(''), hourly_rate: z.string().default(''), max_hours: z.string().default(''),
  deadline: z.string().default(''), tags: z.array(z.string().trim().min(1).max(60)).max(20).default([]), urgent: z.boolean().default(false),
}).superRefine((v, ctx) => {
  const error = v.pricing_type === 'hourly' ? hourlyOfferError(v.hourly_rate, v.max_hours) : !/^\d+(\.\d{1,2})?$/.test(v.fixed_price) || Number(v.fixed_price) < 5 || !Number.isFinite(Number(v.fixed_price)) ? 'Enter a fixed price of at least $5.' : null;
  if (error) ctx.addIssue({ code: 'custom', message: error });
}).transform((v): TaskConfiguration => ({ title: v.title ?? '', description: v.description ?? '', category: v.category ?? 'Other', pricing_type: v.pricing_type ?? 'fixed', fixed_price: v.pricing_type === 'hourly' ? '' : v.fixed_price ?? '', hourly_rate: v.pricing_type === 'hourly' ? v.hourly_rate ?? '' : '', max_hours: v.pricing_type === 'hourly' ? v.max_hours ?? '' : '', deadline: v.pricing_type === 'hourly' ? '' : v.deadline ?? '', tags: v.tags ?? [], urgent: v.pricing_type === 'hourly' || (v.urgent ?? false) }));
export type TaskConfiguration = { title: string; description: string; category: (typeof TASK_CATEGORIES)[number]; pricing_type: 'fixed' | 'hourly'; fixed_price: string; hourly_rate: string; max_hours: string; deadline: string; tags: string[]; urgent: boolean };
export type ConfigurationInput = Omit<TaskConfiguration, 'category'> & { category: TaskConfiguration['category'] | '' };
export const emptyConfiguration: ConfigurationInput = { title: '', description: '', category: '', pricing_type: 'fixed', fixed_price: '', hourly_rate: '', max_hours: '', deadline: '', tags: [], urgent: false };
/** Tag on a draft saved from an hourly Dashtask post nobody took (owner's wording). */
export const NO_PICK_DRAFT_TAG = 'No pick';
/** Drafts saved from expired hourly posts and still unused; recurring drafts (no source post) are listed under Recurring Tasks. */
export const noPickDrafts = <T extends { source_task_id: string | null; status: string }>(drafts: T[]): T[] => drafts.filter(d => d.source_task_id !== null && d.status === 'draft');
export const toolNames = { templates: 'Task Templates', recurring: 'Recurring Tasks', spending: 'Spending Insights' } as const;
export type ClientTool = keyof typeof toolNames;
export function isClientTool(value: string | null): value is ClientTool { return value === 'templates' || value === 'recurring' || value === 'spending'; }
export type SpendingRecord = { id: string; task_id: string; title: string; category: string; pricing_type: string; currency: string; at: string; amount: number; task_status: string; reference: string | null };
export type SpendingFilters = { from: string; to: string; category: string; type: string; currency: string };
export function filterSpending(records: SpendingRecord[], f: SpendingFilters) {
  return records.filter(r => r.currency === f.currency && (!f.from || r.at.slice(0, 10) >= f.from) && (!f.to || r.at.slice(0, 10) <= f.to) && (f.category === 'all' || r.category === f.category) && (f.type === 'all' || r.pricing_type === f.type));
}
export function spendingStats(records: SpendingRecord[]) {
  const total = records.reduce((s, r) => s + Number(r.amount), 0);
  const completedIds = new Set(records.filter(r => Number(r.amount) > 0 && ['approved', 'resolved'].includes(r.task_status)).map(r => r.task_id));
  const completedCost = records.filter(r => completedIds.has(r.task_id)).reduce((s, r) => s + Number(r.amount), 0);
  const months = new Map<string, number>(); const categories = new Map<string, number>(); const types = new Map<string, number>();
  records.forEach(r => { const month = r.at.slice(0, 7); months.set(month, (months.get(month) ?? 0) + Number(r.amount)); categories.set(r.category, (categories.get(r.category) ?? 0) + Number(r.amount)); types.set(r.pricing_type, (types.get(r.pricing_type) ?? 0) + Number(r.amount)); });
  return { total, completed: completedIds.size, averageCost: completedIds.size ? completedCost / completedIds.size : 0, months: [...months].sort(([a], [b]) => a.localeCompare(b)).map(([name, amount]) => ({ name, amount })), categories: [...categories].map(([name, amount]) => ({ name, amount })).sort((a,b) => b.amount-a.amount), types: ['fixed','hourly'].map(name => ({ name, amount: types.get(name) ?? 0 })) };
}
export function periodDifference(current: number, previous: number) { return { difference: current - previous, percent: previous > 0 ? (current - previous) / previous * 100 : null }; }

export type SpendingReportComparison = { label: string; current: number; previous: number; difference: number; percent: number | null };
// Quote every field and neutralise formulas in user-supplied text before opening the report in a spreadsheet.
function reportCell(value: string | number | null) {
  const text = String(value ?? '');
  const safe = typeof value === 'string' && (/^[\s]*[=+\-@]/.test(text) || /^[\t\r\n]/.test(text)) ? `'${text}` : text;
  return `"${safe.replace(/"/g, '""')}"`;
}
export function spendingReportCsv(records: SpendingRecord[], filters: SpendingFilters, averageMonthlySpending: number, comparison: SpendingReportComparison, generatedAt = new Date()) {
  const stats = spendingStats(records);
  const thisMonth = generatedAt.toISOString().slice(0, 7);
  const monthTotal = records.filter(r => r.at.slice(0, 7) === thisMonth).reduce((sum, r) => sum + Number(r.amount), 0);
  const rows: (string | number | null)[][] = [
    ['Spending Insights report'], ['Generated (UTC)', generatedAt.toISOString()],
    ['From', filters.from || 'All time'], ['To', filters.to || 'All time'], ['Category', filters.category === 'all' ? 'All categories' : filters.category], ['Payment type', filters.type === 'all' ? 'All payment types' : filters.type], ['Currency', filters.currency],
    [], ['Summary'], ['Total Actual Spending', stats.total, filters.currency], ['Current-Month Spending', monthTotal, filters.currency], ['Average Monthly Spending', averageMonthlySpending, filters.currency], ['Completed Tasks', stats.completed], ['Average Cost per Completed Task', stats.averageCost, filters.currency], ['Highest-Spending Category', stats.categories[0]?.name ?? '—'],
    [], ['Period Comparison', comparison.label], ['Current period', comparison.current, filters.currency], ['Previous period', comparison.previous, filters.currency], ['Difference', comparison.difference, filters.currency], ['Difference (%)', comparison.percent],
    [], ['Monthly Spending Trend'], ['Month', 'Amount', 'Currency'], ...stats.months.map(row => [row.name, row.amount, filters.currency]),
    [], ['Spending by Category'], ['Category', 'Amount', 'Currency'], ...stats.categories.map(row => [row.name, row.amount, filters.currency]),
    [], ['Fixed vs Hourly Spending'], ['Payment type', 'Amount', 'Currency'], ...stats.types.map(row => [row.name, row.amount, filters.currency]),
    [], ['Transactions'], ['Date (UTC)', 'Task', 'Task ID', 'Category', 'Payment type', 'Task status', 'Reference', 'Amount', 'Currency'],
    ...records.map(r => [r.at, r.title, r.task_id, r.category, r.pricing_type, r.task_status, r.reference ?? 'Confirmed payment', Number(r.amount), r.currency]),
  ];
  return '\uFEFF' + rows.map(row => row.map(reportCell).join(',')).join('\r\n');
}

export const activityLabels: Record<string,string> = { creation: 'Task Creation', assignment: 'Task Assignment', submission: 'Submission', revision: 'Revision', completion: 'Completion', payment: 'Payment', refund: 'Refund', cancellation: 'Cancellation', dispute: 'Dispute', other: 'Other' };
export const activityStatuses = ['successful', 'pending', 'failed', 'cancelled', 'disputed', 'taken_down'];
export const activityStatusLabel = (status: string) => status === 'taken_down' ? 'Taken down' : status.charAt(0).toUpperCase() + status.slice(1);

export type ActivityTransaction = { work?: number | null; fee?: number | null; hourly_rate?: number | null; hours?: number | null; paid_at?: string | null; received?: number | null; refund?: number | null; currency?: string | null; task_status?: string | null };
export type ActivityRecord = { id: string; task_id: string; title: string; created_at: string; event: string; status: string; transaction_reference: string | null; category: string | null; pricing_type: string | null; worker_name: string | null; transaction: ActivityTransaction | null };
/** The amounts shown in Transaction details. Stored figures only: the total is work plus service fee, and "received" is the provider-confirmed amount when one was recorded. */
export function transactionAmounts(t: ActivityTransaction | null) {
  if (!t) return [] as { label: string; amount: number }[];
  if (t.refund != null) return [{ label: 'Refund', amount: Number(t.refund) }];
  const rows: { label: string; amount: number }[] = [];
  if (t.work != null) rows.push({ label: t.hours != null && t.hourly_rate != null ? `Work (${Number(t.hours)} h × ${Number(t.hourly_rate)}/hr)` : 'Work', amount: Number(t.work) });
  if (t.fee != null) rows.push({ label: 'Service fee', amount: Number(t.fee) });
  if (t.work != null && t.fee != null) rows.push({ label: 'Total', amount: Math.round((Number(t.work) + Number(t.fee)) * 100) / 100 });
  if (t.received != null) rows.push({ label: 'Amount received', amount: Number(t.received) });
  return rows;
}

/** "Weekly", "Every 3 days": how a recurring schedule is described on cards for both clients and workers. */
export const recurrenceLabel = (frequency: string, intervalDays: number) => frequency === 'custom' ? `Every ${intervalDays} ${intervalDays === 1 ? 'day' : 'days'}` : frequency === 'daily' ? 'Daily' : frequency === 'weekly' ? 'Weekly' : frequency === 'monthly' ? 'Monthly' : frequency;

/**
 * The deadline offered when a recurring posting is reviewed, as the local "yyyy-MM-ddTHH:mm" the posting form expects.
 * Each posting is due when the next one starts. A posting reviewed late keeps the same working time, counted from now, so the deadline is never in the past.
 */
export function occurrenceDeadline(scheduledAt: string | null, deadlineAt: string | null, now = new Date()): string {
  if (!deadlineAt) return '';
  const due = new Date(deadlineAt);
  if (Number.isNaN(due.getTime())) return '';
  const start = scheduledAt ? new Date(scheduledAt) : null;
  const hour = 3_600_000;
  const length = start && !Number.isNaN(start.getTime()) ? Math.max(due.getTime() - start.getTime(), hour) : 24 * hour;
  const chosen = due.getTime() - now.getTime() >= hour ? due : new Date(now.getTime() + length);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${chosen.getFullYear()}-${pad(chosen.getMonth() + 1)}-${pad(chosen.getDate())}T${pad(chosen.getHours())}:${pad(chosen.getMinutes())}`;
}
