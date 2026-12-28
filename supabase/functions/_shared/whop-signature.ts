const safeEqual = (a: string, b: string) => { if (a.length !== b.length) return false; let r = 0; for (let i=0; i<a.length; i++) r |= a.charCodeAt(i)^b.charCodeAt(i); return r===0 }
// Standard Webhooks headers are frozen across Whop API versions.
export async function verifyWhopSignature(req: Request, body: string, secret: string, now = Date.now()) {
  const id=req.headers.get('webhook-id'), ts=req.headers.get('webhook-timestamp'), sig=req.headers.get('webhook-signature')
  if (!id || !ts || !sig || !/^\d+$/.test(ts) || !Number.isFinite(Number(ts)) || Math.abs(now/1000-Number(ts))>300) return false
  try {
    const bytes=secret.startsWith('whsec_') ? Uint8Array.from(atob(secret.slice(6)), c=>c.charCodeAt(0)) : new TextEncoder().encode(secret)
    const key=await crypto.subtle.importKey('raw', bytes,{name:'HMAC',hash:'SHA-256'},false,['sign'])
    const signed=await crypto.subtle.sign('HMAC',key,new TextEncoder().encode(`${id}.${ts}.${body}`))
    const expected=btoa(String.fromCharCode(...new Uint8Array(signed)))
    return sig.split(' ').some(s=>s.startsWith('v1,') && safeEqual(s.slice(3),expected))
  } catch { return false }
}
