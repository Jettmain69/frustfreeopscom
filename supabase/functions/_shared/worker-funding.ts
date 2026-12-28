import { paymentClearanceError, platformBalanceError, type WhopAccount } from './whop-clearance.ts';
type Store = { rpc: (fn: string, args: Record<string, unknown>) => PromiseLike<{ data: unknown; error: unknown }> };
export async function workerFundingError(store: Store, workerId: string, companyId: string, amount: number, readPayment: (id: string) => Promise<Record<string, unknown>>, readPlatform: () => Promise<WhopAccount>): Promise<string | null> {
  const clearance = await store.rpc('assert_worker_financial_clearance', { _worker_id: workerId });
  if (clearance.error) return 'Disputed or restricted funds require financial reconciliation before withdrawal.';
  const refs = await store.rpc('worker_funding_references', { _worker_id: workerId });
  if (refs.error || !Array.isArray(refs.data) || !refs.data.length) return 'Verified live earnings are required before withdrawing.';
  try {
    for (let offset = 0; offset < refs.data.length; offset += 4) {
      const errors = await Promise.all(refs.data.slice(offset, offset + 4).map(async ref => {
        if (typeof ref !== 'string' || !/^whop:pay_[A-Za-z0-9]+$/.test(ref)) return 'A funding reference needs financial reconciliation.';
        return paymentClearanceError(await readPayment(ref.slice(5)), companyId);
      }));
      const error = errors.find(Boolean); if (error) return error;
    }
    return platformBalanceError(await readPlatform(), companyId, amount);
  } catch { return 'Whop funding eligibility could not be checked. No withdrawal was started.'; }
}