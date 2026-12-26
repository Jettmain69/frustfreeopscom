export const FFO49_EXPIRY='2027-02-28T18:30:00Z';
/** Eligibility is a new-redemption rule, never a renewal rule. Provider expiry must match before checkout. */
export function ffo49ProviderError(coupon:Record<string,unknown>,company:string,product:string,now=Date.now()):string|null {
 const account=coupon.account as {id?:string}|undefined;const target=coupon.product as {id?:string}|undefined;
 if(account?.id!==company||target?.id!==product||String(coupon.code).toUpperCase()!=='FFO49'||coupon.currency!=='usd'||coupon.promo_type!=='flat_amount'||Number(coupon.amount_off)!==48||Number(coupon.promo_duration_months)!==3)return 'The existing FFO49 coupon does not match the verified Client Pro offer.';
 const expiry=typeof coupon.expires_at==='string'?Date.parse(coupon.expires_at):NaN;
 if(expiry!==Date.parse(FFO49_EXPIRY))return 'FFO49 expiry must be synchronised in Whop before subscription checkout opens.';
 if(now<Date.parse(FFO49_EXPIRY)&&coupon.status!=='active')return 'The FFO49 offer is not active in Whop.';
 return null;
}

export const PRO_PRODUCT = 'prod_5MAjNkQY3PqfI';
export const PRO_VARIANT = 'plan_qDwTYc6bkczpv';

export function matchesStandardPro(v: Record<string, unknown>, company: string) {
  // Recurring checkout adds the one-time fee to the first renewal.
  const due = v?.initial_price_due as { currency?: string; amount?: string } | null | undefined;
  const metadata = v?.metadata as Record<string, unknown> | null;
  return !metadata?.subscription_starts_at &&
    (due === undefined || (due?.currency === 'usd' && typeof due.amount === 'string' && /^97(?:[.]0{1,2})?$/.test(due.amount))) &&
    !!company && v?.id === PRO_VARIANT &&
    (v.account as { id?: string } | null)?.id === company &&
    (v.product as { id?: string } | null)?.id === PRO_PRODUCT &&
    v.currency === 'usd' && v.billing_type === 'renewal' && v.billing_period === 30 &&
    v.initial_price === 0 && v.renewal_price === 97 && (v.trial_period_days === null || v.trial_period_days === 0) &&
    v.allow_multiple_quantity === false && v.adaptive_pricing_enabled === false;
}

export function matchesProPayment(payment: Record<string, unknown>, paymentId: unknown, membershipId: unknown) {
  return payment.id === paymentId && payment.status === 'paid' &&
    payment.variant_id === PRO_VARIANT && payment.product_id === PRO_PRODUCT &&
    typeof membershipId === 'string' && /^mem_[A-Za-z0-9]+$/.test(membershipId) &&
    payment.membership_id === membershipId;
}
