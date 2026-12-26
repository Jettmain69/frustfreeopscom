import { refundHookReady, webhookRoute } from '../../supabase/functions/_shared/whop-signature';
import { expect, it } from 'vitest';
import { validPayoutQuote } from '../../supabase/functions/_shared/payout-flow';
import { matchesStandardPro, PRO_VARIANT } from '../../supabase/functions/_shared/pro-promotion';

const plan = {
  id: PRO_VARIANT, product: { id: 'prod_5MAjNkQY3PqfI' }, account: { id: 'owner' },
  billing_period: 30, billing_type: 'renewal', initial_price: 97, renewal_price: 97,
  currency: 'usd', trial_period_days: null, allow_multiple_quantity: false, adaptive_pricing_enabled: false,
};
it('accepts the agreed client subscription only', () => {
  expect(matchesStandardPro(plan, 'owner')).toBe(true);
  expect(matchesStandardPro(plan, 'other')).toBe(false);
});
it.each([{id:'other'}, {product:null}, {billing_period:31}, {initial_price:49}, {renewal_price:98},
  {currency:'eur'}, {trial_period_days:7}, {allow_multiple_quantity:true}, {adaptive_pricing_enabled:true}])('rejects price or identity drift %j', change => {
  expect(matchesStandardPro({...plan,...change}, 'owner')).toBe(false);
});

const quote = {quote_token:'simulated', payout_method_id:'destination', amount:{currency:'usd',amount:'20.00'}, expires_at:new Date(6000).toISOString()};
it('accepts an unexpired matching quote', () => {
  expect(validPayoutQuote(quote,'destination',20,0)).toBe(true);
});
it.each([{quote_token:' '}, {expires_at:'invalid'}, {expires_at:new Date(5000).toISOString()},
  {payout_method_id:'other'}, {amount:{currency:'eur',amount:'20'}}, {amount:{currency:'usd',amount:'21'}}])('rejects unsafe payout quote %j', change => {
  expect(validPayoutQuote({...quote,...change},'destination',20,0)).toBe(false);
});

it('isolates the opt-in child endpoint and rejects ambiguous routing', () => {
  const url = 'https://example.test/whop-webhook';
  expect(webhookRoute(url)).toBe('existing');
  expect(webhookRoute(url+'?delivery=child')).toBe('child');
  expect(webhookRoute(url+'?delivery=other')).toBeNull();
  expect(webhookRoute(url+'?delivery=child&delivery=child')).toBeNull();
});

it('does not mistake duplicate event names or a child endpoint for refund coverage', () => {
  const hook = {enabled:true, resource_id:'owner', child_resource_events:false,
    api_version_date:'2026-11-25', events:['refund.created','refund.updated']};
  expect(refundHookReady(hook,'owner')).toBe(true);
  expect(refundHookReady(hook,'other')).toBe(false);
  expect(refundHookReady({...hook,child_resource_events:true},'owner')).toBe(false);
  expect(refundHookReady({...hook,events:['refund.created','refund.created']},'owner')).toBe(false);
});
