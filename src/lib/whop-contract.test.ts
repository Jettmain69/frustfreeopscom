import { refundHookReady, webhookRoute } from '../../supabase/functions/_shared/whop-signature';
import { expect, it } from 'vitest';
import { validPayoutQuote } from '../../supabase/functions/_shared/payout-flow';
import { matchesProPayment, matchesStandardPro, PRO_VARIANT } from '../../supabase/functions/_shared/pro-promotion';

const plan = {
  id: PRO_VARIANT, product: { id: 'prod_5MAjNkQY3PqfI' }, account: { id: 'owner' },
  billing_period: 30, billing_type: 'renewal', initial_price: 0, renewal_price: 97,
  currency: 'usd', trial_period_days: null, allow_multiple_quantity: false, adaptive_pricing_enabled: false,
};
it('accepts the agreed client subscription only', () => {
  expect(matchesStandardPro(plan, 'owner')).toBe(true);
  expect(matchesStandardPro({...plan, initial_price_due:{currency:'usd',amount:'97.00'}}, 'owner')).toBe(true);
  expect(matchesStandardPro(plan, 'other')).toBe(false);
});
it.each([{id:'other'}, {product:null}, {billing_period:31}, {initial_price:49}, {initial_price:97}, {initial_price_due:{currency:'usd',amount:'194.00'}}, {metadata:{subscription_starts_at:'later'}}, {renewal_price:98},
  {currency:'eur'}, {trial_period_days:7}, {allow_multiple_quantity:true}, {adaptive_pricing_enabled:true}])('rejects price or identity drift %j', change => {
  expect(matchesStandardPro({...plan,...change}, 'owner')).toBe(false);
});

const quote = {server_time:new Date(0).toISOString(), fee:{currency:'usd',amount:'1.00'},
  net_amount:{currency:'usd',amount:'19.00'}, quote_token:'simulated', payout_method_id:'destination', amount:{currency:'usd',amount:'20.00'}, expires_at:new Date(6000).toISOString()};
it('accepts an unexpired matching quote', () => {
  expect(validPayoutQuote(quote,'destination',20,0)).toBe(true);
  expect(validPayoutQuote(quote,'destination',20,0,1100)).toBe(false);
});
it.each([{quote_token:' '}, {fee:undefined}, {fee:{currency:'eur',amount:'1.00'}},
  {net_amount:{currency:'usd',amount:'18'}}, {server_time:new Date(2000).toISOString()}, {expires_at:'invalid'}, {expires_at:new Date(5000).toISOString()},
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

it('requires matching provider references and paid status before linking Pro', () => {
  const payment = {id:'pay_A', membership_id:'mem_A', status:'paid', variant_id:PRO_VARIANT, product_id:plan.product.id};
  expect(matchesProPayment(payment,'pay_A','mem_A')).toBe(true);
  expect(matchesProPayment(payment,'pay_B','mem_A')).toBe(false);
  expect(matchesProPayment(payment,'pay_A','mem_B')).toBe(false);
  expect(matchesProPayment({...payment,status:'open'},'pay_A','mem_A')).toBe(false);
  expect(matchesProPayment({...payment,variant_id:'other'},'pay_A','mem_A')).toBe(false);
});
