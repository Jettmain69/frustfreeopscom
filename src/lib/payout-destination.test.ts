import { expect, it } from 'vitest';
import { readPayoutDestination, IncompleteAnswer } from '../../supabase/functions/_shared/whop-country-eligibility';
import { workerAccountError, identityStatus } from '../../supabase/functions/_shared/whop-clearance';

const page = (data: unknown[], next?: string) => ({ data, page_info: { has_next_page: Boolean(next), end_cursor: next } });
const method = { id: 'potk_1', status: 'created' };
it('uses the usable default on a later page with the same account filter', async () => {
  const paths: string[] = [];
  const result = await readPayoutDestination(async path => {
    paths.push(path);
    return paths.length === 1 ? page([method], 'a+b') : page([{ id: 'potk_2', status: 'active', is_default: true }]);
  }, 'biz_worker');
  expect(paths).toHaveLength(2);
  expect(paths.every(p => p.includes('account_id=biz_worker&'))).toBe(true);
  expect(paths[1]).toContain('after=a%2Bb');
  expect(result).toMatchObject({ id: 'potk_2', status: 'active' });
});
it.each([{ recipient: { id: 'recipient' } }, { account_id: 'biz_other' }, { account: { id: 'biz_other' } }, { id: method.id }])('rejects ambiguous or cross-worker results %j', async extra => {
  await expect(readPayoutDestination(async () => page([method, { ...method, id: 'potk_2', ...extra }]), 'biz_worker')).rejects.toThrow(IncompleteAnswer);
});
it.each([{ unavailable_reason: 'destination_retired' }, { needs_plaid_reconnect: true }, { bank_verification_state: 'broken' }])('skips unusable defaults %j', async extra => {
  expect(await readPayoutDestination(async () => page([{ ...method, ...extra, id: 'potk_2', is_default: true }, method]), 'biz_worker')).toEqual(method);
});
it('does not use page one after a partial failure', async () => {
  await expect(readPayoutDestination(async path => {
    if (path.includes('after')) throw Error('503');
    return page([method], 'next');
  }, 'biz_worker')).rejects.toThrow(IncompleteAnswer);
});
it.each(['approved', { status: 'approved' }, 'pending', 'rejected', 'incomplete', 'unknown', { status: ['approved'] }])('checks identity consistently for %j', individual => {
  const account = { status: 'active', payouts_enabled: true, verification: { individual } } as Parameters<typeof identityStatus>[0];
  const approved = individual === 'approved' || (typeof individual === 'object' && individual.status === 'approved');
  expect(identityStatus(account) === 'approved').toBe(approved);
  expect(workerAccountError(account) === null).toBe(approved);
});
