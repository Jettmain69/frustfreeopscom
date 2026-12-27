import { expect, it, vi } from 'vitest';
import { recoverWorkerAccount } from '../../supabase/functions/_shared/whop-clearance';

const profile = {whop_account_id:'biz_live', whop_account_environment:'live', whop_sandbox_account_id:'biz_test', whop_live_account_confirmed:false};
const account = {id:'biz_live', parent_account:{id:'biz_owner'}, external_id:'worker'};
const recover = (read: (id:string) => Promise<typeof account>) => recoverWorkerAccount(profile,'biz_owner','worker',read);

it('recovers an unconfirmed live account by verified GET without creating a new one', async () => {
  const read = vi.fn(async () => account);
  expect(await recover(read)).toEqual(account);
  expect(read).toHaveBeenCalledWith('biz_live');
});
it.each([{id:'biz_other'}, {parent_account:{id:'biz_other'}}, {external_id:'other'}, {id:''}])('rejects wrong owner or reference %j', async change => {
  await expect(recover(async () => ({...account,...change}))).rejects.toThrow('ownership');
});
it('retries the same saved reference after a missing account response', async () => {
  const read = vi.fn(async () => account).mockRejectedValueOnce(new Error('404'));
  await expect(recover(read)).rejects.toThrow('404');
  expect(await recover(read)).toEqual(account);
  expect(read.mock.calls).toEqual([['biz_live'],['biz_live']]);
});
it('never sends a sandbox or ambiguous reference to the live provider', async () => {
  const read = vi.fn(async () => account);
  const lookup = (change:Partial<typeof profile>) => recoverWorkerAccount({...profile,...change},'biz_owner','worker',read);
  await expect(lookup({whop_account_environment:'sandbox'})).rejects.toThrow();
  await expect(lookup({whop_account_id:'biz_test'})).rejects.toThrow();
  expect(await lookup({whop_account_id:'biz_test',whop_account_environment:'sandbox'})).toBeNull();
  expect(read).not.toHaveBeenCalled();
});
