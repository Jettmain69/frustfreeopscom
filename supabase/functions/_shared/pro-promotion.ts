export const FFO49_EXPIRY='2027-02-28T18:30:00Z';
export const FFO49_ID = 'promo_kzDpzLi5nmAT';

// A product-scoped coupon and matching catalog are necessary but do not prove
// buyer eligibility or guarantee that Whop will apply the discount at checkout.
export function ffo49ProviderError(
  coupon: Record<string, unknown>, company: string, variant: Record<string, unknown>, now = Date.now(),
): string | null {
  if (!Number.isFinite(now) || now >= Date.parse(FFO49_EXPIRY)) return 'FFO49 has expired.';
  if (!matchesStandardPro(variant, company) ||
      coupon.id !== FFO49_ID || (coupon.account as {id?: string} | null)?.id !== company ||
      (coupon.product as {id?: string} | null)?.id !== PRO_PRODUCT ||
      String(coupon.code).toUpperCase() !== 'FFO49' || coupon.currency !== 'usd' ||
      coupon.promo_type !== 'flat_amount' || coupon.amount_off !== 48 ||
      coupon.duration !== 'repeating' || coupon.promo_duration_months !== 3 ||
      coupon.existing_memberships_only !== false || coupon.churned_users_only !== false) {
    return 'FFO49 does not match the current FFO Pro monthly offer.';
  }
  if (typeof coupon.expires_at !== 'string' || !/(Z|[+-]\d{2}:\d{2})$/.test(coupon.expires_at) ||
      Date.parse(coupon.expires_at) !== Date.parse(FFO49_EXPIRY)) {
    return 'FFO49 expiry must be synchronised in Whop before checkout.';
  }
  if (coupon.status !== 'active' || !(coupon.unlimited_stock === true ||
      (typeof coupon.stock === 'number' && typeof coupon.uses === 'number' && coupon.stock > coupon.uses))) {
    return 'FFO49 is unavailable.';
  }
  return null;
}

export function proCheckoutError(body: Record<string, unknown>) {
  if (body?.kind === 'pro' && (body.consent !== 'standard_usd_97_monthly' ||
      Object.keys(body).some(key => !['kind', 'consent', 'app_origin'].includes(key)))) {
    return 'FFO49 is unavailable. No checkout was created. Standard Pro requires separate consent.';
  }
  return null;
}

export function proCheckoutKey(userId: string) {
  return `pro-${PRO_VARIANT}-${userId}`;
}

// Pinned public catalog identities. The deployment must also opt in via WHOP_PRO_PLAN_ID.
export const PRO_PRODUCT = 'prod_v3Ity8E1aPbUe';
export const PRO_VARIANT = 'plan_q9ODomuHBHh3Y';
const archivedVariant = 'plan_qDwTYc6bkczpv';
const archivedProduct = 'prod_5MAjNkQY3PqfI';

// The previous pair is only valid for servicing an already-linked membership.
export function membershipPlan(m: Record<string, unknown>, linkedId: unknown, configuredPlan: string | undefined) {
  if (m.product_id === archivedProduct && m.variant_id === archivedVariant &&
      typeof linkedId === 'string' && linkedId === m.id) return archivedVariant;
  return configuredPlan === PRO_VARIANT && m.product_id === PRO_PRODUCT && m.variant_id === PRO_VARIANT
    ? PRO_VARIANT : null;
}

export function currentProduct(product: Record<string, unknown>, company: string) {
  return !!company && product.id === PRO_PRODUCT && product.title === 'FFO Pro' &&
    product.visibility === 'visible' && (product.account as {id?: string} | null)?.id === company &&
    (product.default_variant as {id?: string} | null)?.id === PRO_VARIANT;
}

export async function hasOpenPro(userId: string, company: string, read: (path: string) => Promise<{
  data: Array<{metadata?: {kind?: string; user_id?: string}; status?: string}>;
  page_info: {has_next_page: boolean; end_cursor?: string};
}>) {
  const query = new URLSearchParams({account_id: company, first: '100'});
  const seen = new Set<string>();
  for (;;) {
    const page = await read('/memberships?' + query);
    if (page.data.some(m => m.metadata?.kind === 'pro' && m.metadata.user_id === userId &&
      !['canceled','expired'].includes(m.status ?? ''))) return true;
    if (page.page_info?.has_next_page === false) return false;
    const cursor = page.page_info?.end_cursor;
    if (!cursor || seen.has(cursor)) throw new Error('Incomplete membership lookup');
    seen.add(cursor);
    query.set('after', cursor);
  }
}


export function matchesStandardPro(v: Record<string, unknown>, company: string) {
  // Recurring checkout adds the one-time fee to the first renewal.
  const due = v?.initial_price_due as { currency?: string; amount?: string } | null | undefined;
  const metadata = v?.metadata as Record<string, unknown> | null;
  return !metadata?.subscription_starts_at &&
    (due?.currency === 'usd' && typeof due.amount === 'string' && /^97(?:[.]0{1,2})?$/.test(due.amount)) &&
    !!company && v?.id === PRO_VARIANT && v.visibility === 'visible' && v.release_method === 'buy_now' &&
    v.split_pay_required_payments == null && v.expiration_days == null &&
    (v.unlimited_stock === true || (typeof v.stock === 'number' && v.stock > 0)) &&
    (v.account as { id?: string } | null)?.id === company &&
    (v.product as { id?: string } | null)?.id === PRO_PRODUCT &&
    v.currency === 'usd' && v.billing_type === 'renewal' && v.billing_period === 30 &&
    v.initial_price === 0 && v.renewal_price === 97 && (v.trial_period_days === null || v.trial_period_days === 0) &&
    v.allow_multiple_quantity === false && v.adaptive_pricing_enabled === true &&
    v.collect_tax === true && v.tax_type === 'exclusive';
}

export function matchesProPayment(payment: Record<string, unknown>, paymentId: unknown, membershipId: unknown, linkedId?: string | null) {
  // Settlement subtotal precedes tax and discounts. Buyer presentment and final totals can differ.
  const subtotal = payment.subtotal as {amount?: string; currency?: string} | null;
  if (payment.variant_id === PRO_VARIANT && (payment.promo_code_id != null || subtotal?.currency !== 'usd' ||
      typeof subtotal.amount !== 'string' || !/^97(?:[.]0{1,2})?$/.test(subtotal.amount))) return false;
  return payment.id === paymentId && payment.status === 'paid' &&
    ((payment.variant_id === PRO_VARIANT && payment.product_id === PRO_PRODUCT) ||
      (linkedId === membershipId && payment.variant_id === archivedVariant && payment.product_id === archivedProduct)) &&
    typeof membershipId === 'string' && /^mem_[A-Za-z0-9]+$/.test(membershipId) &&
    payment.membership_id === membershipId;
}

// Keep past-due access unchanged during provider retries. Cancellation requests alone do not end access.
export function proAccess(status: unknown): boolean | null {
  if (status === 'active') return true;
  if (status === 'expired' || status === 'canceled') return false;
  return null;
}
