import { beforeEach, expect, it, vi } from 'vitest';
const rpc = vi.fn(), invoke = vi.fn(), errorToast = vi.fn();
vi.mock('@/integrations/supabase/client', () => ({ supabase: { rpc: (...args: unknown[]) => rpc(...args), functions: { invoke: (...args: unknown[]) => invoke(...args) } } }));
vi.mock('sonner', () => ({ toast: { error: (...args: unknown[]) => errorToast(...args) } }));
import { startClientProCheckout } from './live-payments';
beforeEach(() => { vi.clearAllMocks(); vi.stubGlobal('window', { confirm: vi.fn(() => true), location: { origin: 'https://frustfreeops.com' } }); });
it('never creates checkout while the founder money lock is disabled', async () => { rpc.mockResolvedValue({ data: false, error: null }); expect(await startClientProCheckout()).toBeNull(); expect(invoke).not.toHaveBeenCalled(); });
it('uses the existing account-tagged Pro handler and origin', async () => { rpc.mockResolvedValue({ data: true, error: null }); invoke.mockResolvedValue({ data: { url: 'https://whop.com/checkout/test' }, error: null }); expect(await startClientProCheckout()).toBe('https://whop.com/checkout/test'); expect(invoke).toHaveBeenCalledWith('whop-checkout', { body: { kind: 'pro', consent: 'standard_usd_97_monthly', app_origin: 'https://frustfreeops.com' } }); });
it('never falls back to the untagged page on failure', async () => { rpc.mockResolvedValue({ data: true, error: null }); invoke.mockResolvedValue({ data: null, error: {} }); expect(await startClientProCheckout()).toBeNull(); expect(errorToast).toHaveBeenCalled(); });
it.each(['http://whop.com/checkout/test', 'https://attacker.test/checkout', 'https://whop.com.attacker.test'])('refuses an unsafe checkout destination %s', async url => { rpc.mockResolvedValue({ data: true, error: null }); invoke.mockResolvedValue({ data: { url }, error: null }); expect(await startClientProCheckout()).toBeNull(); });
it('never opens checkout when standard pricing is declined', async () => {
  rpc.mockResolvedValue({ data: true, error: null });
  vi.mocked(window.confirm).mockReturnValue(false);
  expect(await startClientProCheckout()).toBeNull();
  expect(invoke).not.toHaveBeenCalled();
});
