import { describe, expect, it } from 'vitest';
import { extraChargeCheckout } from '../../supabase/functions/_shared/extra-charge-checkout';

describe('extra charge checkout', () => {
  const payment = { charge_id: 'charge-1', task_id: 'project-2', client_id: 'client-3', title: 'Editing', total_amount: '54', checkout_origin: 'https://frustfreeops.com' };
  it('returns directly to the same project Messages after checkout', () => {
    expect(extraChargeCheckout(payment, 'company').redirect_url).toBe('https://frustfreeops.com/dashboard?task=project-2&panel=messages&extra_charge=charge-1');
  });
  it('charges the server snapshot and identifies the extra charge independently of the task payment', () => {
    const checkout = extraChargeCheckout(payment, 'company');
    expect(checkout.variant.initial_price).toBe(54);
    expect(checkout.variant.currency).toBe('usd');
    expect(checkout.metadata).toEqual({ kind: 'extra_charge', charge_id: 'charge-1', task_id: 'project-2', user_id: 'client-3' });
    expect(checkout.variant.billing_type).toBe('one_time');
  });
});
