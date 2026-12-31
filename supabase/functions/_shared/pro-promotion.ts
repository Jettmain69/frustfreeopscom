export const FFO49_CODE='FFO49';
export const FFO49_EXPIRY='2027-02-28T18:30:00Z';
type Row=Record<string,unknown>;
const id=(value:unknown)=>(value as {id?:string}|null|undefined)?.id;

/** The configured plan must be the owner's own $97/month Client Pro plan, whichever product it sits under. */
export function proPlanError(plan:Row,company:string,planId:string):string|null {
 const ok=plan.id===planId&&id(plan.account)===company&&Boolean(id(plan.product))&&plan.currency==='usd'&&plan.billing_type==='renewal'&&Number(plan.billing_period)===30&&Number(plan.renewal_price)===97&&Number(plan.initial_price)===0;
 return ok?null:'The Client Pro plan in Whop does not match $97 per month.';
}

/** Whop keeps archived codes with the same name, so only the active one counts. */
export const activeFfo49=(codes:Row[])=>codes.find(c=>String(c.code).toUpperCase()===FFO49_CODE&&c.status==='active');

/** Hosted checkout is owner-approved with a full-price warning; verify the offer before opening it. */
export function hostedFfo49Error(coupon:Row|null|undefined,company:string,product:string,now=Date.now()):string|null {
 if(now>=Date.parse(FFO49_EXPIRY))return 'FFO49 has ended. Reopen checkout to review the standard monthly price.';
 const error=ffo49ProviderError(coupon,company,product,now);
 if(error)return error;
 if(id(coupon?.product)!==product||Date.parse(String(coupon?.expires_at))!==Date.parse(FFO49_EXPIRY)||
    coupon?.unlimited_stock!==true||coupon?.one_per_customer!==true||coupon?.new_users_only!==false||
    coupon?.churned_users_only!==false||coupon?.existing_memberships_only!==false)
   return 'The FFO49 expiry or eligibility could not be verified. No checkout was opened.';
 return null;
}

/** Read only active codes and follow provider pagination rather than assuming the first page is complete. */
export async function readFfo49(read:(path:string)=>Promise<any>,company:string):Promise<Row|null> {
 let cursor:string|undefined;
 for(let page=0;page<20;page++) {
  const query=new URLSearchParams({account_id:company,status:'active',first:'100'});
  if(cursor)query.set('after',cursor);
  const result=await read(`/promo_codes?${query}`);
  if(!Array.isArray(result.data))throw new Error('Could not verify FFO49.');
  const code=activeFfo49(result.data);
  if(code) {
   if(typeof code.id!=='string'||!/^promo_[A-Za-z0-9]+$/.test(code.id))throw new Error('Invalid FFO49 reference.');
   return await read(`/promo_codes/${code.id}`);
  }
  if(!result.page_info?.has_next_page)return null;
  const next=result.page_info?.end_cursor;
  if(typeof next!=='string'||next===cursor)throw new Error('Could not verify all promo codes.');
  cursor=next;
 }
 throw new Error('Could not finish verifying FFO49.');
}

/**
 * New redemptions only, never renewals. Before the deadline the active code must give the advertised terms;
 * after it, a code still active in Whop would keep discounting, so checkout stays shut until it is ended there.
 * `coupon` is the single-code response: Whop leaves `account` out of the list.
 */
export function ffo49ProviderError(coupon:Row|null|undefined,company:string,product:string,now=Date.now()):string|null {
 const endsAt=typeof coupon?.expires_at==='string'?Date.parse(coupon.expires_at):Infinity;
 if(now>=Date.parse(FFO49_EXPIRY))return coupon?.status==='active'&&!(endsAt<=now)?'FFO49 has ended but is still active in Whop.':null;
 if(!coupon||coupon.status!=='active'||endsAt<=now)return 'The FFO49 offer is not active in Whop.';
 const restricted=id(coupon.product);
 if(id(coupon.account)!==company||(restricted&&restricted!==product)||String(coupon.code).toUpperCase()!==FFO49_CODE||coupon.currency!=='usd'||coupon.promo_type!=='flat_amount'||Number(coupon.amount_off)!==48||Number(coupon.promo_duration_months)!==3)return 'The active FFO49 coupon does not match the Client Pro offer.';
 return null;
}

/** Checkout links have no coupon field; Whop reads the code from the address and shows it to the buyer. */
export function withFfo49(purchaseUrl:string,now=Date.now()):string {
 if(now>=Date.parse(FFO49_EXPIRY))return purchaseUrl;
 const url=new URL(purchaseUrl);url.searchParams.set('promoCode',FFO49_CODE);return url.href;
}

/** The standalone checkout must never substitute a different product or a trial. */
export function standardProError(plan:Row,company:string,planId:string):string|null {
 if(planId!=='plan_q9ODomuHBHh3Y'||id(plan.product)!=='prod_v3Ity8E1aPbUe'||plan.initial_price==null||
    (plan.trial_period_days!=null&&plan.trial_period_days!==0)||plan.adaptive_pricing_enabled!==true||
    plan.tax_type!=='exclusive'||plan.collect_tax!==true)return 'The standard Client Pro checkout terms could not be verified.';
 return proPlanError(plan,company,planId);
}
