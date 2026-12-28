import { expect, it, vi } from 'vitest';
import { isProTestAccount, isProTestEvent, proTestOpen, readProTest } from '../../supabase/functions/_shared/pro-test';
const buyer = '11111111-1111-4111-8111-111111111111', other = '22222222-2222-4222-8222-222222222222';
const end = Date.parse('2026-12-31T20:00:00Z'), test = readProTest(`${buyer}|2026-12-31T20:00:00Z`);

it('opens Pro checkout for the approved account only, and only until the window ends', () => {
  expect(proTestOpen(test, buyer, end - 1)).toBe(true);
  expect(proTestOpen(test, buyer, end)).toBe(false);
  expect(proTestOpen(test, other, end - 1)).toBe(false);
});
it('approves nobody when the setting is missing or unreadable', () => {
  for (const raw of [undefined, '', '|', buyer, `${buyer}|soon`, '*|2026-12-31T20:00:00Z', '|2026-12-31T20:00:00Z']) {
    expect(readProTest(raw)).toBeNull();
    expect(proTestOpen(readProTest(raw), buyer, 0)).toBe(false);
  }
});
it('still lets the approved buyer cancel after the window', () => {
  expect(isProTestAccount(test, buyer)).toBe(true);
  expect(isProTestAccount(test, other)).toBe(false);
});
it('settles only the approved buyer\'s own Pro purchase, as recorded by Whop', async () => {
  const check = (metadata: unknown, type = 'payment.succeeded', id = 'pay_A1') => isProTestEvent(test, type, { id, metadata: { kind: 'pro', user_id: buyer } }, async () => ({ metadata }));
  expect(await check({ kind: 'pro', user_id: buyer })).toBe(true);
  expect(await check({ kind: 'pro', user_id: buyer }, 'membership.activated', 'mem_A1')).toBe(true);
  expect(await check({ kind: 'pro', user_id: other })).toBe(false);
  for (const kind of ['task', 'task_post', 'hourly_task', 'extra_charge', 'payment_method']) expect(await check({ kind, user_id: buyer })).toBe(false);
  expect(await check(null)).toBe(false);
});
it('never looks up or settles payouts, refunds, cards or malformed references', async () => {
  const lookup = vi.fn(async () => ({ metadata: { kind: 'pro', user_id: buyer } }));
  for (const [type, id] of [['payout.updated', 'pout_1'], ['refund.created', 'rf_1'], ['setup_intent.succeeded', 'seti_1'], ['payment_method.created', 'payt_1'], ['payment.succeeded', 'pay_1/../x']]) expect(await isProTestEvent(test, type, { id }, lookup)).toBe(false);
  expect(await isProTestEvent(null, 'payment.succeeded', { id: 'pay_A1' }, lookup)).toBe(false);
  expect(lookup).not.toHaveBeenCalled();
});
it('asks Whop to retry when its record cannot be read', async () => {
  await expect(isProTestEvent(test, 'payment.succeeded', { id: 'pay_A1' }, async () => { throw new Error('down'); })).rejects.toThrow('down');
});
