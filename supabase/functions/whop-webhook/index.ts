import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors'
import { createClient } from 'npm:@supabase/supabase-js@2'
import { z } from 'npm:zod@3'

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })
const Event = z.object({ type: z.string(), data: z.record(z.unknown()).default({}) })
const Meta = z.object({ kind: z.enum(['task', 'pro', 'payment_method']), task_id: z.string().uuid().optional(), user_id: z.string().uuid().optional() })

function b64(bytes: ArrayBuffer) { return btoa(String.fromCharCode(...new Uint8Array(bytes))) }
function safeEqual(a: string, b: string) { if (a.length !== b.length) return false; let r = 0; for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i); return r === 0 }

// Standard Webhooks signature check (webhook-id, webhook-timestamp, webhook-signature).
async function verify(req: Request, body: string, secret: string) {
  const id = req.headers.get('webhook-id'), ts = req.headers.get('webhook-timestamp'), sig = req.headers.get('webhook-signature')
  if (!id || !ts || !sig) return false
  if (Math.abs(Date.now() / 1000 - Number(ts)) > 300) return false
  const keyBytes = secret.startsWith('whsec_') ? Uint8Array.from(atob(secret.slice(6)), c => c.charCodeAt(0)) : new TextEncoder().encode(secret)
  const key = await crypto.subtle.importKey('raw', keyBytes, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  const expected = b64(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(`${id}.${ts}.${body}`)))
  return sig.split(' ').some(part => safeEqual(part.split(',')[1] ?? '', expected))
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405)
  const secret = Deno.env.get('WHOP_WEBHOOK_SECRET')
  if (!secret) return json({ error: 'Not configured' }, 503)
  const body = await req.text()
  if (!(await verify(req, body, secret))) return json({ error: 'Invalid signature' }, 401)
  const parsed = Event.safeParse(JSON.parse(body))
  if (!parsed.success) return json({ error: 'Invalid event' }, 400)
  const { type, data } = parsed.data
  const meta = Meta.safeParse(data.metadata ?? (data.checkout_configuration as Record<string, unknown> | undefined)?.metadata ?? (data.membership as Record<string, unknown> | undefined)?.metadata)
  if (!meta.success) return json({ ignored: true })
  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
  try {
    if (meta.data.kind === 'task' && type === 'payment.succeeded' && meta.data.task_id) {
      const raw = data.total ?? data.final_amount ?? data.amount
      const amount = raw == null || Number.isNaN(Number(raw)) ? null : Number(raw)
      const { error } = await admin.rpc('confirm_task_payment_internal', { _task_id: meta.data.task_id, _amount: amount, _reference: `whop:${String(data.id ?? crypto.randomUUID())}`, _actor: null })
      if (error) { console.error('task payment', error); return json({ error: 'Could not confirm' }, 500) }
    } else if (meta.data.kind === 'payment_method' && meta.data.user_id && ['setup_intent.succeeded', 'payment_method.created'].includes(type)) {
      const { error } = await admin.rpc('confirm_payment_method_internal', { _user_id: meta.data.user_id, _on_file: true })
      if (error) { console.error('payment method', error); return json({ error: 'Could not update payment method' }, 500) }
    } else if (meta.data.kind === 'pro' && meta.data.user_id) {
      const active = ['payment.succeeded', 'membership.activated', 'membership.went_valid'].includes(type)
      const inactive = ['membership.deactivated', 'membership.went_invalid'].includes(type)
      if (active || inactive) {
        const { error } = await admin.rpc('confirm_pro_payment_internal', { _user_id: meta.data.user_id, _active: active })
        if (error) { console.error('pro', error); return json({ error: 'Could not update plan' }, 500) }
      }
    }
    return json({ ok: true })
  } catch (e) { console.error(e); return json({ error: 'Failed' }, 500) }
})
