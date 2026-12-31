import { paymentClearanceError, platformBalanceError, type WhopAccount } from './whop-clearance.ts';
type Store = { rpc: (fn: string, args: Record<string, unknown>) => PromiseLike<{ data: unknown; error: unknown }> };
export type FundingAvailability = { state: 'ready' | 'settling' | 'blocked'; message: string | null; available_at: string | null };
const blocked = (message: string): FundingAvailability => ({ state: 'blocked', message, available_at: null });
export async function workerFundingAvailability(store: Store, workerId: string, companyId: string, amount: number, readPayment: (id: string) => Promise<Record<string, unknown>>, readPlatform: () => Promise<WhopAccount>, now = Date.now()): Promise<FundingAvailability> {
  const clearance = await store.rpc('assert_worker_financial_clearance', { _worker_id: workerId });
  if (clearance.error) return blocked('Disputed or restricted funds require financial reconciliation before withdrawal.');
  const refs = await store.rpc('worker_funding_references', { _worker_id: workerId });
  if (refs.error || !Array.isArray(refs.data) || !refs.data.length) return blocked('Verified live earnings are required before withdrawing.');
  try {
    let latest = 0;
    for (let offset = 0; offset < refs.data.length; offset += 4) {
      const errors = await Promise.all(refs.data.slice(offset, offset + 4).map(async ref => {
        if (typeof ref !== 'string' || !/^whop:pay_[A-Za-z0-9]+$/.test(ref)) return 'A funding reference needs financial reconciliation.';
        const payment = await readPayment(ref.slice(5));
        const settled = typeof payment.settlement_time_at === 'string' ? Date.parse(payment.settlement_time_at) : NaN;
        // A known future settlement is a date, not a guarantee. All other restrictions still take precedence.
        const error = paymentClearanceError(payment, companyId, Number.isFinite(settled) && settled > now ? settled : now);
        if (!error && settled > now) latest = Math.max(latest, settled);
        return error;
      }));
      const error = errors.find(Boolean); if (error) return blocked(error);
    }
    if (latest) return { state: 'settling', available_at: new Date(latest).toISOString(), message: `Whop expects your funding payments to settle by ${new Date(latest).toUTCString()}. Try withdrawing after that time; any holds, bank limits and payout checks still apply.` };
    const error = platformBalanceError(await readPlatform(), companyId, amount);
    return error ? blocked(error) : { state: 'ready', available_at: null, message: null };
  } catch { return blocked('Whop funding eligibility could not be checked. No withdrawal was started.'); }
}
export async function workerFundingError(...args: Parameters<typeof workerFundingAvailability>): Promise<string | null> {
  return (await workerFundingAvailability(...args)).message;
}