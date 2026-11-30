import { describe, expect, it, vi } from 'vitest';
import { issueOrFindRefund, moneyAmount, refundMatches, type RefundRecord } from '../../supabase/functions/_shared/whop-refunds';

const request = { id: 'test-refund', payment_id: 'pay_example', amount: 500, status: 'pending' };
const refund: RefundRecord = { id: 'ref_example', payment_id: request.payment_id, amount: { amount: '500.00', currency: 'usd' }, status: 'succeeded', metadata: { refund_request_id: request.id } };
const payment = { id: request.payment_id, account_id: 'biz_test', currency: 'usd', status: 'paid', refundable: true, total: { amount: '545.00', currency: 'usd' }, refunded_amount: { amount: '0.00', currency: 'usd' } };
const response = (data: unknown) => new Response(JSON.stringify(data), { status: 200 });
const page = (data: RefundRecord[]) => ({ data, page_info: { has_next_page: false } });
describe('Whop refunds', () => {
  it('parses current Money values but rejects absent or invalid funding amounts', () => {
    expect(moneyAmount({ amount: '515.00', currency: 'usd' })).toBe(515);
    expect(moneyAmount(null)).toBeNull(); expect(moneyAmount('NaN')).toBeNull();
  });
  it('refunds only the $500 work price, never the $15 protection fee or other fees', async () => {
    const fetcher = vi.fn().mockResolvedValueOnce(response(page([]))).mockResolvedValueOnce(response(payment)).mockResolvedValueOnce(response(payment)).mockResolvedValueOnce(response(page([refund])));
    expect(await issueOrFindRefund('test-key', 'biz_test', request, fetcher)).toEqual(refund);
    const [url, init] = fetcher.mock.calls[2];
    expect(url).toBe('https://api.whop.com/api/v1/payments/pay_example/refund');
    expect(JSON.parse(init.body).partial_amount).toBe(500);
    expect(init.headers['Idempotency-Key']).toBe('task-refund-test-refund');
  });
  it('reuses a prior matching refund without charging/refunding twice', async () => {
    const fetcher = vi.fn().mockResolvedValue(response(page([refund])));
    expect(await issueOrFindRefund('test-key', 'biz_test', request, fetcher)).toEqual(refund);
    expect(fetcher).toHaveBeenCalledTimes(1);
  });
  it('does not mark an asynchronous pending refund succeeded', async () => {
    const pending = { ...refund, status: 'pending' };
    const fetcher = vi.fn().mockResolvedValue(response(page([pending])));
    expect((await issueOrFindRefund('test-key', 'biz_test', request, fetcher))?.status).toBe('pending');
  });
  it('rejects other payments, currencies, amounts, and unrelated refund metadata', () => {
    expect(refundMatches(refund, request)).toBe(true);
    expect(refundMatches({ ...refund, payment_id: 'pay_other' }, request)).toBe(false);
    expect(refundMatches({ ...refund, amount: { amount: '500', currency: 'eur' } }, request)).toBe(false);
    expect(refundMatches({ ...refund, amount: { amount: '515', currency: 'usd' } }, request)).toBe(false);
    expect(refundMatches({ ...refund, metadata: {} }, request)).toBe(false);
  });
  it('rejects unpaid payments and foreign merchant payments before issuing a refund', async () => {
    for (const invalid of [{ ...payment, status: 'pending' }, { ...payment, account_id: 'biz_other' }]) {
      const fetcher = vi.fn().mockResolvedValueOnce(response(page([]))).mockResolvedValueOnce(response(invalid));
      await expect(issueOrFindRefund('test-key', 'biz_test', request, fetcher)).rejects.toThrow('paid USD payment');
      expect(fetcher).toHaveBeenCalledTimes(2);
    }
  });
  it('surfaces missing Whop permissions without claiming success', async () => {
    await expect(issueOrFindRefund('test-key', 'biz_test', request, vi.fn().mockResolvedValue(new Response('{}', { status: 403 })))).rejects.toThrow('payment:manage');
  });
});