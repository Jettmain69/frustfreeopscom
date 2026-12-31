import { afterEach, beforeEach, expect, it, vi } from 'vitest';
const invoke = vi.fn(), errorToast = vi.fn();
vi.mock('@/integrations/supabase/client', () => ({ supabase: { functions: { invoke: (...args: unknown[]) => invoke(...args) } } }));
vi.mock('sonner', () => ({ toast: { error: (...args: unknown[]) => errorToast(...args) } }));
import { startClientProCheckout } from './live-payments';
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });
beforeEach(() => { vi.clearAllMocks(); vi.spyOn(Date, 'now').mockReturnValue(Date.parse('2027-03-01T00:00:00Z')); vi.stubGlobal('window', { confirm: vi.fn(() => true), location: { origin: 'https://frustfreeops.com' } }); });
it('opens nothing and shows the reason when the server keeps payments locked', async () => {
  invoke.mockResolvedValue({ data: null, error: { context: new Response(JSON.stringify({ error: 'Live payments are paused' }), { status: 503 }) } });
  expect(await startClientProCheckout()).toBeNull();
  expect(errorToast).toHaveBeenCalledWith('Live payments are paused');
});
it('uses the existing account-tagged Pro handler and origin', async () => { invoke.mockResolvedValue({ data: { url: 'https://whop.com/checkout/test' }, error: null }); expect(await startClientProCheckout()).toBe('https://whop.com/checkout/test'); expect(invoke).toHaveBeenCalledWith('whop-checkout', { body: { kind: 'pro', consent: 'standard_97_usd_monthly', app_origin: 'https://frustfreeops.com' } }); });
it('never falls back to the untagged page on failure', async () => { invoke.mockResolvedValue({ data: null, error: {} }); expect(await startClientProCheckout()).toBeNull(); expect(errorToast).toHaveBeenCalled(); });
it.each(['http://whop.com/checkout/test', 'https://attacker.test/checkout', 'https://whop.com.attacker.test'])('refuses an unsafe checkout destination %s', async url => { invoke.mockResolvedValue({ data: { url }, error: null }); expect(await startClientProCheckout()).toBeNull(); });

it('requires separate consent before opening standard recurring checkout', async () => {
  vi.mocked(window.confirm).mockReturnValue(false);
  expect(await startClientProCheckout()).toBeNull();
  expect(invoke).not.toHaveBeenCalled();
});


it('prefills FFO49 for new or returning clients before the deadline with explicit full-price warning', async () => {
  vi.mocked(Date.now).mockReturnValue(Date.parse('2027-02-28T18:29:59Z'));
  invoke.mockResolvedValue({ data: { url: 'https://whop.com/checkout/test?promoCode=FFO49' }, error: null });
  expect(await startClientProCheckout()).toBe('https://whop.com/checkout/test?promoCode=FFO49');
  expect(invoke).toHaveBeenCalledWith('whop-checkout', { body: { kind: 'pro', consent: 'ffo49_hosted_49_three_then_97', app_origin: window.location.origin } });
  const terms = vi.mocked(window.confirm).mock.calls[0][0];
  expect(terms).toContain('first 3 billing cycles, then US$97/month');
  expect(terms).toContain('removing the code, or Whop rejecting it');
  expect(terms).toContain('Check that the discount is applied before paying');
});
it('refuses a standard-price link returned for promotional consent', async () => {
  vi.mocked(Date.now).mockReturnValue(Date.parse('2027-02-01T00:00:00Z'));
  invoke.mockResolvedValue({ data: { url: 'https://whop.com/checkout/test' }, error: null });
  expect(await startClientProCheckout()).toBeNull();
  expect(errorToast).toHaveBeenCalled();
});
it('requires new standard consent at the exact end of 28 February in India', async () => {
  vi.mocked(Date.now).mockReturnValue(Date.parse('2027-02-28T18:30:00Z'));
  invoke.mockResolvedValue({ data: { url: 'https://whop.com/checkout/test' }, error: null });
  expect(await startClientProCheckout()).toBe('https://whop.com/checkout/test');
  expect(invoke.mock.calls[0][1].body.consent).toBe('standard_97_usd_monthly');
});
