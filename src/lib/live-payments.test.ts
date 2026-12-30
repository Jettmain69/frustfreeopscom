import { beforeEach, expect, it, vi } from 'vitest';
const invoke = vi.fn(), errorToast = vi.fn();
vi.mock('@/integrations/supabase/client', () => ({ supabase: { functions: { invoke: (...args: unknown[]) => invoke(...args) } } }));
vi.mock('sonner', () => ({ toast: { error: (...args: unknown[]) => errorToast(...args) } }));
import { startClientProCheckout } from './live-payments';
beforeEach(() => { vi.clearAllMocks(); vi.stubGlobal('window', { confirm: vi.fn(() => true), location: { origin: 'https://frustfreeops.com' } }); });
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
