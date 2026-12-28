import { refundHookReady, webhookRoute } from '../../supabase/functions/_shared/whop-signature';
import { expect, it } from 'vitest';
import { validPayoutQuote } from '../../supabase/functions/_shared/payout-flow';
import { matchesProPayment, matchesStandardPro, PRO_VARIANT, PRO_PRODUCT, currentProduct, membershipPlan, hasOpenPro, proAccess } from '../../supabase/functions/_shared/pro-promotion';

const plan = {
  id: PRO_VARIANT, product: { id: PRO_PRODUCT }, visibility: 'visible', release_method: 'buy_now', unlimited_stock: true, account: { id: 'owner' },
  billing_period: 30, billing_type: 'renewal', initial_price: 0, renewal_price: 97,
  currency: 'usd', trial_period_days: null, allow_multiple_quantity: false, adaptive_pricing_enabled: true,
  initial_price_due: {currency:'usd', amount:'97'}, collect_tax: true, tax_type:'exclusive',
};
it('accepts the agreed client subscription only', () => {
  expect(matchesStandardPro(plan, 'owner')).toBe(true);
  expect(matchesStandardPro({...plan, initial_price_due:{currency:'usd',amount:'97.00'}}, 'owner')).toBe(true);
  expect(matchesStandardPro(plan, 'other')).toBe(false);
});
it.each([{visibility:'archived'}, {release_method:'waitlist'}, {split_pay_required_payments:3}, {expiration_days:30}, {unlimited_stock:false, stock:0}, {id:'other'}, {product:null}, {billing_period:31}, {initial_price:49}, {initial_price:97}, {initial_price_due:{currency:'usd',amount:'194.00'}}, {metadata:{subscription_starts_at:'later'}}, {renewal_price:98},
  {currency:'eur'}, {trial_period_days:7}, {allow_multiple_quantity:true}, {adaptive_pricing_enabled:false}, {adaptive_pricing_enabled:undefined},
  {initial_price_due:undefined}, {tax_type:'inclusive'}, {collect_tax:false}, {billing_type:'one_time'},
  {product:{id:'another'}}, {account:{id:'other'}}])('rejects price or identity drift %j', change => {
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
  const payment = {id:'pay_A', subtotal:{currency:'usd',amount:'97.00'}, membership_id:'mem_A', status:'paid', variant_id:PRO_VARIANT, product_id:plan.product.id};
  const localized = {...payment, presentment_total:{currency:'inr',amount:'9000'},
    tax:{amount:'5'}, total:{currency:'usd',amount:'102'}};
  expect(matchesProPayment(localized,'pay_A','mem_A')).toBe(true);
  expect(matchesProPayment({...localized, subtotal:{currency:'usd',amount:'92'}, total:{currency:'usd',amount:'97'}},'pay_A','mem_A')).toBe(false);
  for (const change of [{promo_code_id:'unexpected'}, {subtotal:null}, {subtotal:{currency:'usd',amount:'49.00'}}, {subtotal:{currency:'eur',amount:'97'}}])
    expect(matchesProPayment({...payment,...change},'pay_A','mem_A')).toBe(false);
  expect(matchesProPayment(payment,'pay_B','mem_A')).toBe(false);
  expect(matchesProPayment(payment,'pay_A','mem_B')).toBe(false);
  expect(matchesProPayment({...payment,status:'open'},'pay_A','mem_A')).toBe(false);
  expect(matchesProPayment({...payment,variant_id:'other'},'pay_A','mem_A')).toBe(false);
});

it('requires the visible FFO Pro product owned by the configured company and its default plan', () => {
  const product = {id:PRO_PRODUCT, title:'FFO Pro', visibility:'visible', account:plan.account, default_variant:{id:PRO_VARIANT}};
  expect(currentProduct(product,'owner')).toBe(true);
  for (const change of [{id:'wrong'}, {account:null}, {visibility:'archived'}, {title:'Other'}, {default_variant:null}])
    expect(currentProduct({...product,...change},'owner')).toBe(false);
});

it('permits historical service only for the linked archived subscription', () => {
  const old = {id:'mem_existing', variant_id:'plan_qDwTYc6bkczpv', product_id:'prod_5MAjNkQY3PqfI'};
  expect(membershipPlan(old, null, PRO_VARIANT)).toBeNull();
  expect(membershipPlan(old, 'mem_other', PRO_VARIANT)).toBeNull();
  expect(membershipPlan(old, old.id, PRO_VARIANT)).toBe(old.variant_id);
  const fresh = {...old, variant_id:PRO_VARIANT, product_id:PRO_PRODUCT};
  expect(membershipPlan(fresh, null, old.variant_id)).toBeNull();
  expect(membershipPlan(fresh, null, PRO_VARIANT)).toBe(PRO_VARIANT);
  const charge = {...old, id:'pay_1', status:'paid', membership_id:old.id};
  expect(matchesProPayment(charge,charge.id,old.id)).toBe(false);
  expect(matchesProPayment(charge,charge.id,old.id,old.id)).toBe(true);
});

it('blocks duplicate checkout across membership pages including retrying subscriptions', async () => {
  const metadata = {kind:'pro',user_id:'client'};
  const read = async (path:string) => path.includes('after=next')
    ? {data:[{metadata,status:'past_due'}],page_info:{has_next_page:false}}
    : {data:[{metadata,status:'canceled'}],page_info:{has_next_page:true,end_cursor:'next'}};
  expect(await hasOpenPro('client','owner',read)).toBe(true);
  expect(await hasOpenPro('other','owner',read)).toBe(false);
  await expect(hasOpenPro('other','owner',()=>read(''))).rejects.toThrow('Incomplete');
});

it('keeps grace-period access and follows provider status at the effective cancellation date', () => {
  expect(proAccess('active')).toBe(true);
  for (const status of ['past_due','scheduled','unresolved',undefined]) expect(proAccess(status)).toBeNull();
  for (const status of ['expired','canceled']) expect(proAccess(status)).toBe(false);
});
