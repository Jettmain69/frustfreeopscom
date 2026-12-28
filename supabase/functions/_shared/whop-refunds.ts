// Current Whop API, pinned to the documented Money/Refund schemas.
import { WHOP_API_BASE } from './whop-env.ts';
export const WHOP_API = WHOP_API_BASE;
export const API_VERSION = '2026-11-25';
export type RefundRequest = { id: string; payment_id: string; amount: number | string; status: string };
export type RefundRecord = { id: string; payment_id: string; status: string; amount: unknown; currency?: string; metadata?: Record<string, unknown> };
export function moneyAmount(value: unknown): number | null {
  const raw = typeof value === 'object' && value !== null && 'amount' in value ? (value as { amount: unknown }).amount : value;
  if ((typeof raw !== 'string' && typeof raw !== 'number') || raw === '') return null;
  const amount = Number(raw);
  return Number.isFinite(amount) && amount >= 0 ? amount : null;
}
export function refundMatches(refund: RefundRecord, request: RefundRequest): boolean {
  const currency = typeof refund.amount === 'object' && refund.amount !== null && 'currency' in refund.amount ? (refund.amount as { currency: unknown }).currency : refund.currency;
  const amount = moneyAmount(refund.amount);
  return refund.payment_id === request.payment_id && refund.metadata?.refund_request_id === request.id
    && currency === 'usd' && amount !== null && Math.round(amount * 100) === Math.round(Number(request.amount) * 100);
}
export async function whopRequest(key: string, path: string, init: RequestInit = {}, fetcher: typeof fetch = fetch) {
  const response = await fetcher(`${WHOP_API}${path}`, { ...init, headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json', 'Api-Version-Date': API_VERSION, ...init.headers }, signal: AbortSignal.timeout(20_000) });
  if (!response.ok) {
    // Do not log provider payloads: payment responses can contain buyer details.
    throw new Error(response.status === 403 ? 'Whop denied access. The payment key needs payment:manage and payment:basic:read permissions.' : `Whop could not process the refund (HTTP ${response.status}). Please retry.`);
  }
  return await response.json();
}
export async function findRefund(key: string, request: RefundRequest, fetcher: typeof fetch) {
  let cursor: string | undefined;
  for (let page = 0; page < 20; page++) {
    const query = new URLSearchParams({ payment_id: request.payment_id, first: '100' });
    if (cursor) query.set('after', cursor);
    const result = await whopRequest(key, `/refunds?${query}`, {}, fetcher);
    if (!Array.isArray(result.data)) throw new Error('Whop returned an invalid refund list. No new refund was issued.');
    const match = result.data.find((r: RefundRecord) => r.metadata?.refund_request_id === request.id);
    if (match) {
      if (!refundMatches(match, request)) throw new Error('Whop refund details do not match this request.');
      return match as RefundRecord;
    }
    if (!result.page_info?.has_next_page) return null;
    const next = result.page_info?.end_cursor;
    if (typeof next !== 'string' || next === cursor) throw new Error('Whop refund pagination could not be verified.');
    cursor = next;
  }
  throw new Error('Too many refunds to safely reconcile this payment.');
}
export async function issueOrFindRefund(key: string, companyId: string, request: RefundRequest, fetcher: typeof fetch = fetch): Promise<RefundRecord | null> {
  if (!/^pay_[A-Za-z0-9]+$/.test(request.payment_id) || !(Number(request.amount) > 0)) throw new Error('Invalid refund request.');
  // Search persistent metadata before issuing: protects repeat clicks even after idempotency keys expire.
  const existing = await findRefund(key, request, fetcher);
  if (existing) return existing;
  const payment = await whopRequest(key, `/payments/${request.payment_id}`, {}, fetcher);
  if (payment.id !== request.payment_id || payment.account_id !== companyId || payment.currency !== 'usd' || payment.status !== 'paid') throw new Error('A paid USD payment belonging to your Whop account is required.');
  const total = moneyAmount(payment.total);
  const refunded = moneyAmount(payment.refunded_amount) ?? 0;
  if (!payment.refundable || total === null || Number(request.amount) > Math.round((total - refunded) * 100) / 100) throw new Error('Whop cannot refund the requested amount on this payment.');
  await whopRequest(key, `/payments/${request.payment_id}/refund`, {
    method: 'POST', headers: { 'Idempotency-Key': `task-refund-${request.id}` },
    body: JSON.stringify({ partial_amount: Number(request.amount), metadata: { kind: 'task_refund', refund_request_id: request.id } }),
  }, fetcher);
  return await findRefund(key, request, fetcher);
}