import { describe, expect, it, vi } from 'vitest';
import { webcrypto } from 'node:crypto';
import { verifyWhopSignature } from '../../supabase/functions/_shared/whop-signature';
import { liveMoneyError, liveRecordError, moneyStartError, subscriptionActionError } from '../../supabase/functions/_shared/whop-live';
import { WHOP_API_BASE, WHOP_MODE } from '../../supabase/functions/_shared/whop-env';
const cryptoImpl = webcrypto as unknown as Crypto;
vi.stubGlobal('crypto', cryptoImpl);
const body='{"type":"test.unsupported","data":{}}', secret='local-test-fixture-only';
async function signed(timestamp=String(Math.floor(Date.now()/1000)), payload=body, version='v1') {
 const key=await cryptoImpl.subtle.importKey('raw',new TextEncoder().encode(secret),{name:'HMAC',hash:'SHA-256'},false,['sign']);
 const sig=await cryptoImpl.subtle.sign('HMAC',key,new TextEncoder().encode(`fixture-id.${timestamp}.${payload}`));
 return new Request('https://example.test',{headers:{'webhook-id':'fixture-id','webhook-timestamp':timestamp,'webhook-signature':`${version},${Buffer.from(sig).toString('base64')}`}});
}
describe('Live Whop safety',()=>{
 it('uses live API only',()=>{expect(WHOP_MODE).toBe('live');expect(WHOP_API_BASE).toBe('https://api.whop.com/api/v1');});
 it('accepts a signed current delivery',async()=>expect(await verifyWhopSignature(await signed(),body,secret)).toBe(true));
 it('accepts provider-issued base64 signing secrets',async()=>expect(await verifyWhopSignature(await signed(),body,'whsec_'+Buffer.from(secret).toString('base64'))).toBe(true));
 it('rejects tampered data',async()=>expect(await verifyWhopSignature(await signed(),body+' ',secret)).toBe(false));
 it('rejects stale and future replays',async()=>{for(const offset of [-301,301])expect(await verifyWhopSignature(await signed(String(Math.floor(Date.now()/1000)+offset)),body,secret)).toBe(false);});
 it.each(['NaN','Infinity','abc',''])('rejects invalid timestamps %s',async ts=>expect(await verifyWhopSignature(await signed(ts),body,secret)).toBe(false));
 it('rejects unknown signature versions and missing headers',async()=>{expect(await verifyWhopSignature(await signed(undefined,body,'v2'),body,secret)).toBe(false);expect(await verifyWhopSignature(new Request('https://example.test'),body,secret)).toBe(false);});
 it('fails closed when the switch is off or unreadable',async()=>{for(const result of [{data:false,error:null},{data:true,error:{}},{data:null,error:null}]) expect(await liveMoneyError({rpc:async()=>result})).not.toBeNull();});
 it('allows only an explicitly approved switch',async()=>expect(await liveMoneyError({rpc:async()=>({data:true,error:null})})).toBeNull());
 it('rejects historical or unreadable financial records',async()=>{expect(await liveRecordError({rpc:async()=>({data:false,error:null})},'tasks','id')).not.toBeNull();expect(await liveRecordError({rpc:async()=>({data:true,error:null})},'tasks','id')).toBeNull();});
});

describe('Controlled launch',()=>{
 const store=(money:unknown,allowed:unknown,calls:unknown[]=[])=>({rpc:async(fn:string,args?:Record<string,unknown>)=>{calls.push([fn,args]);return {data:fn==='live_money_enabled'?money:allowed,error:null};}});
 it('needs both the money switch and an open account',async()=>{expect(await moneyStartError(store(false,true),'user')).toContain('paused');expect(await moneyStartError(store(true,false),'user')).toContain('not open');expect(await moneyStartError(store(true,null),'user')).toContain('not open');expect(await moneyStartError(store(true,true),'user')).toBeNull();});
 it('checks the exact account and amount',async()=>{const calls:unknown[]=[];await moneyStartError(store(true,true,calls),'user',12.5);expect(calls[1]).toEqual(['money_start_allowed',{_user:'user',_amount:12.5}]);});
 it('does not let a legacy Pro test secret authorise financial operations',async()=>{
  vi.stubGlobal('Deno',{env:{get:()=> '11111111-1111-4111-8111-111111111111|2099-01-01T00:00:00Z'}});
  try {
   expect(await liveMoneyError(store(false,true))).toContain('paused');
   expect(await moneyStartError(store(false,true),'11111111-1111-4111-8111-111111111111',97)).toContain('paused');
   expect(await subscriptionActionError(store(false,true),'cancel')).toContain('paused');
  } finally { vi.unstubAllGlobals(); }
 });
 it('allows status reads while locked without requesting any money permission',async()=>{
  const calls:unknown[]=[];
  expect(await subscriptionActionError(store(false,false,calls),'status')).toBeNull();
  expect(calls).toEqual([]);
 });
 it('lets an existing subscriber stop renewals after the purchase window closes while money remains enabled',async()=>{
  const calls:unknown[]=[];
  expect(await subscriptionActionError(store(true,false,calls),'cancel')).toBeNull();
  expect(calls).toEqual([['live_money_enabled',undefined]]);
 });
});
