import { beforeEach, describe, expect, it, vi } from 'vitest';
import { checkoutFailure, PAYMENTS_UNAVAILABLE } from '../../supabase/functions/_shared/whop-checkout-error';
import { startHourlyCharge, startWhopCheckout, taskAmountOwed } from './checkout';

const invoke = vi.hoisted(() => vi.fn());
vi.mock('@/integrations/supabase/client', () => ({ supabase: { functions: { invoke } } }));
vi.stubGlobal('window', { location: { origin: 'https://frustfreeops.com' } });
beforeEach(() => invoke.mockReset());

describe('taskAmountOwed', () => {
  it('adds approved price and platform fee', () => { expect(taskAmountOwed(50, 4)).toBe(54); });
  it('rounds to cents', () => { expect(taskAmountOwed(10.1, 1.005)).toBe(11.11); });
  it('treats a missing fee as zero', () => { expect(taskAmountOwed(25, null)).toBe(25); });
});

describe('checkout refusals', () => {
  it('logs why Whop refused and tells the client nothing was charged', () => {
    const failure = checkoutFailure(403, JSON.stringify({ error: { type: 'forbidden', message: 'You are not authorized' }, email: 'buyer@example.com' }), 'Could not start checkout.');
    expect(failure.log).toContain('[403] forbidden: You are not authorized');
    expect(failure.log).not.toContain('buyer@example.com');
    expect(failure.message).toBe(PAYMENTS_UNAVAILABLE);
  });
  it('never logs an unrecognised body and keeps the usual message for other failures', () => {
    const failure = checkoutFailure(500, '<html>buyer@example.com</html>', 'Could not start checkout.');
    expect(failure.log).toBe('Whop checkout [500] no reason given');
    expect(failure.message).toBe('Could not start checkout.');
  });
  it("shows the server's reason instead of a generic message", async () => {
    const refused = (error: string) => ({ data: null, error: { context: new Response(JSON.stringify({ error }), { status: 502 }) } });
    invoke.mockResolvedValueOnce(refused(PAYMENTS_UNAVAILABLE));
    await expect(startWhopCheckout({ kind: 'task_post', postId: 'p' })).rejects.toThrow(PAYMENTS_UNAVAILABLE);
    invoke.mockResolvedValueOnce(refused('This task is not awaiting payment.'));
    await expect(startHourlyCharge('t')).rejects.toThrow('This task is not awaiting payment.');
  });
  it('falls back to the generic message when the server gives no reason', async () => {
    invoke.mockResolvedValueOnce({ data: null, error: new Error('offline') });
    await expect(startWhopCheckout({ kind: 'payment_method' })).rejects.toThrow('Checkout is not available right now.');
  });
});
