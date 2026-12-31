import { describe, expect, it } from 'vitest';
import { workerFundingAvailability } from '../../supabase/functions/_shared/worker-funding';
import { withdrawalDateMessage } from './withdrawal-availability';

const now = Date.parse('2026-12-31T09:35:00Z');
const payment = { account_id: 'platform', currency: 'usd', status: 'paid', settlement_time_at: '2027-01-05T00:00:00Z', holds: [] };
const platform = { id: 'platform', status: 'active', payouts_enabled: true, capabilities: { transfer: 'active' }, balances: [{ symbol: 'USD', breakdown: { available: '100' } }] };
const store = (refs = ['whop:pay_One']) => ({ rpc: async (name: string) => ({ data: name === 'worker_funding_references' ? refs : null, error: null }) });

describe('Worker withdrawal dates', () => {
  it('reports the actual provider date without reading or moving platform funds while settling', async () => {
    let platformReads = 0;
    const result = await workerFundingAvailability(store(), 'worker', 'platform', 11.7, async () => payment, async () => { platformReads++; return platform; }, now);
    expect(result.state).toBe('settling');
    expect(result.available_at).toBe('2027-01-05T00:00:00.000Z');
    expect(platformReads).toBe(0);
  });
  it('uses the latest applicable date across funding references, including later pages of the batch', async () => {
    const refs = ['whop:pay_A', 'whop:pay_B', 'whop:pay_C', 'whop:pay_D', 'whop:pay_E'];
    const result = await workerFundingAvailability(store(refs), 'worker', 'platform', 20, async id => ({ ...payment, settlement_time_at: id === 'pay_E' ? '2027-01-07T00:00:00Z' : '2027-01-05T00:00:00Z' }), async () => platform, now);
    expect(result.available_at).toBe('2027-01-07T00:00:00.000Z');
  });
  it('never promises a date if any funding is held, unknown or not verified', async () => {
    for (const changed of [{ holds: [{}] }, { holds: null }, { settlement_time_at: null }, { account_id: 'other' }, { status: 'pending' }]) {
      const result = await workerFundingAvailability(store(['whop:pay_One', 'whop:pay_Two']), 'worker', 'platform', 20, async id => id === 'pay_One' ? payment : { ...payment, ...changed }, async () => platform, now);
      expect(result.state).toBe('blocked');
      expect(result.available_at).toBeNull();
    }
  });
  it('rechecks settled platform balance at and after the date instead of treating a date as permission', async () => {
    const at = Date.parse(payment.settlement_time_at);
    expect((await workerFundingAvailability(store(), 'worker', 'platform', 11.7, async () => payment, async () => platform, at)).state).toBe('ready');
    const result = await workerFundingAvailability(store(), 'worker', 'platform', 11.7, async () => payment, async () => ({ ...platform, payouts_enabled: false }), at + 1);
    expect(result.state).toBe('blocked');
    expect(result.available_at).toBeNull();
  });
  it('formats dates in the worker device timezone and labels it', () => {
    const expected = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZoneName: 'short' }).format(new Date(payment.settlement_time_at));
    expect(withdrawalDateMessage(payment.settlement_time_at)).toContain(expected);
    expect(withdrawalDateMessage(null)).toBeNull();
    expect(withdrawalDateMessage('invalid')).toBeNull();
  });
});