import { expect, it, vi } from 'vitest';
import { findProMembership, proMembershipChange } from '../../supabase/functions/_shared/pro-membership';

it('turns Pro on for a first subscription and off when that same one ends', () => {
  expect(proMembershipChange({ id: 'mem_A', status: 'active' }, null)).toBe('activate');
  expect(proMembershipChange({ id: 'mem_A', status: 'canceling' }, 'mem_A')).toBe('activate');
  for (const status of ['canceled', 'expired', 'completed']) expect(proMembershipChange({ id: 'mem_A', status }, 'mem_A')).toBe('deactivate');
});
it('never removes Pro because an older subscription ended', () => {
  expect(proMembershipChange({ id: 'mem_Old', status: 'canceled' }, 'mem_New', 'active')).toBe('ignore');
  expect(proMembershipChange({ id: 'mem_Old', status: 'expired' }, null)).toBe('ignore');
});
it('holds a second live subscription for review and accepts a replacement for an ended one', () => {
  for (const status of ['active', 'past_due', 'canceling']) expect(proMembershipChange({ id: 'mem_B', status: 'active' }, 'mem_A', status)).toBe('review');
  expect(proMembershipChange({ id: 'mem_B', status: 'active' }, 'mem_A', 'canceled')).toBe('activate');
});
it('keeps Pro unchanged while a payment is overdue', () => expect(proMembershipChange({ id: 'mem_A', status: 'past_due' }, 'mem_A')).toBe('ignore'));

const mine = { id: 'mem_Mine', status: 'active', metadata: { kind: 'pro', user_id: 'me' } };
it('finds the buyer\'s own live subscription on any page', async () => {
  const call = vi.fn(async (path: string) => path.includes('after=c1') ? { data: [mine] } : { data: [{ ...mine, id: 'mem_Other', metadata: { kind: 'pro', user_id: 'someone' } }, { ...mine, id: 'mem_Ended', status: 'expired' }, { ...mine, id: 'mem_Task', metadata: { kind: 'task_post', user_id: 'me' } }], page_info: { has_next_page: true, end_cursor: 'c1' } });
  expect(await findProMembership(call, 'biz_company', 'me')).toBe('mem_Mine');
  expect(await findProMembership(async () => ({ data: [] }), 'biz_company', 'me')).toBeNull();
});
it('stops instead of guessing when Whop repeats a page', async () => {
  await expect(findProMembership(async () => ({ data: [], page_info: { has_next_page: true, end_cursor: 'same' } }), 'biz_company', 'me')).rejects.toThrow('safely');
});
