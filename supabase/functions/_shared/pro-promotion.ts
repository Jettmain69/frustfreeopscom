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
