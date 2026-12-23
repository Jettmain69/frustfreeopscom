// Standard Web Push (RFC 8030) with VAPID (RFC 8292) and aes128gcm payload encryption (RFC 8291).
// No third-party push account: messages go straight to the browser vendor's push service.
import { p256 } from 'npm:@noble/curves@1.8.1/p256'

const enc = new TextEncoder()
export const b64u = (b: Uint8Array) => btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
export const fromB64u = (s: string) => {
  const p = s.replace(/-/g, '+').replace(/_/g, '/')
  return Uint8Array.from(atob(p + '='.repeat((4 - (p.length % 4)) % 4)), c => c.charCodeAt(0))
}
const concat = (...parts: Uint8Array[]) => {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0))
  let at = 0
  for (const p of parts) { out.set(p, at); at += p.length }
  return out
}

// The backend posts to this address, so it must be one of the browser vendors' push services (mirrors is_push_endpoint()).
const PUSH_HOST = /^(fcm\.googleapis\.com|[a-z0-9-]+\.push\.services\.mozilla\.com|[a-z0-9.-]+\.notify\.windows\.com|[a-z0-9.-]+\.push\.apple\.com)$/
export const isPushEndpoint = (value: string) => {
  try { const u = new URL(value); return u.protocol === 'https:' && !u.port && PUSH_HOST.test(u.hostname) } catch { return false }
}

export type VapidKeys = { publicKey: string; signingKey: CryptoKey }

/** The key pair is derived from one stored secret, so it is the same on every deployment and is never regenerated. */
export async function vapidKeys(seed: string): Promise<VapidKeys> {
  const d = new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode('ffo-web-push-v1:' + seed)))
  const pub = p256.getPublicKey(d, false)
  const signingKey = await crypto.subtle.importKey('jwk',
    { kty: 'EC', crv: 'P-256', d: b64u(d), x: b64u(pub.slice(1, 33)), y: b64u(pub.slice(33)) },
    { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign'])
  return { publicKey: b64u(pub), signingKey }
}

async function vapidAuthorization(endpoint: string, keys: VapidKeys, subject: string) {
  const part = (o: unknown) => b64u(enc.encode(JSON.stringify(o)))
  const unsigned = `${part({ typ: 'JWT', alg: 'ES256' })}.${part({ aud: new URL(endpoint).origin, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: subject })}`
  const sig = new Uint8Array(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, keys.signingKey, enc.encode(unsigned)))
  return `vapid t=${unsigned}.${b64u(sig)}, k=${keys.publicKey}`
}

const hkdf = async (salt: Uint8Array, ikm: Uint8Array, info: Uint8Array, bytes: number) => {
  const key = await crypto.subtle.importKey('raw', ikm.slice(), 'HKDF', false, ['deriveBits'])
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt: salt.slice(), info: info.slice() }, key, bytes * 8))
}

/** Encrypts a message so only the member's browser can read it. */
export async function encryptPayload(plaintext: string, p256dh: string, auth: string): Promise<Uint8Array> {
  const uaPublic = fromB64u(p256dh)
  const authSecret = fromB64u(auth)
  const local = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']) as CryptoKeyPair
  const localPublic = new Uint8Array(await crypto.subtle.exportKey('raw', local.publicKey))
  const uaKey = await crypto.subtle.importKey('raw', uaPublic, { name: 'ECDH', namedCurve: 'P-256' }, false, [])
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: uaKey }, local.privateKey, 256))
  const ikm = await hkdf(authSecret, shared, concat(enc.encode('WebPush: info\0'), uaPublic, localPublic), 32)
  const salt = crypto.getRandomValues(new Uint8Array(16))
  const cek = await hkdf(salt, ikm, enc.encode('Content-Encoding: aes128gcm\0'), 16)
  const nonce = await hkdf(salt, ikm, enc.encode('Content-Encoding: nonce\0'), 12)
  const key = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['encrypt'])
  const sealed = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, key, concat(enc.encode(plaintext), new Uint8Array([2]))))
  const header = new Uint8Array(21)
  header.set(salt, 0)
  new DataView(header.buffer).setUint32(16, 4096)
  header[20] = localPublic.length
  return concat(header, localPublic, sealed)
}

export type PushTarget = { endpoint: string; p256dh: string; auth: string }

/** Returns the push service's HTTP status: 201 delivered, 404/410 the device is gone. */
export async function sendPush(target: PushTarget, payload: unknown, keys: VapidKeys, subject: string): Promise<number> {
  if (!isPushEndpoint(target.endpoint)) return 400
  const body = await encryptPayload(JSON.stringify(payload), target.p256dh, target.auth)
  const res = await fetch(target.endpoint, {
    method: 'POST', redirect: 'manual', signal: AbortSignal.timeout(8000),
    headers: { Authorization: await vapidAuthorization(target.endpoint, keys, subject), 'Content-Encoding': 'aes128gcm', 'Content-Type': 'application/octet-stream', TTL: '86400', Urgency: 'high' },
    body: body.slice(),
  })
  await res.body?.cancel()
  return res.status
}
