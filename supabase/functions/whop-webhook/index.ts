import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors'
import { createClient } from 'npm:@supabase/supabase-js@2'
import { z } from 'npm:zod@3'
import { moneyAmount, refundMatches, type RefundRecord, type RefundRequest } from '../_shared/whop-refunds.ts'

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
  const parsed = Event.safeParse(await Promise.resolve().then(() => JSON.parse(body)).catch(() => null))
  if (!parsed.success) return json({ error: 'Invalid event' }, 400)
  const { type, data } = parsed.data
  const backendUrl = Deno.env.get('SUPABASE_URL'), serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  if (!backendUrl || !serviceKey) return json({ error: 'Not configured' }, 503)
  const admin = createClient(backendUrl, serviceKey)
  if (['refund.created', 'refund.updated'].includes(type)) {
    const refund = data as unknown as RefundRecord
    const requestId = refund.metadata?.refund_request_id
    if (typeof requestId !== 'string') return json({ ignored: true })
    const { data: request, error } = await admin.from('task_refunds').select('id,payment_id,amount,status').eq('id', requestId).maybeSingle()
    if (error) return json({ error: 'Could not read refund' }, 500)
    if (!request || !refundMatches(refund, request as RefundRequest)) return json({ error: 'Refund mismatch' }, 400)
    const failure = ['failed', 'canceled', 'requires_action'].includes(refund.status) ? 'Whop refund failed or needs attention.' : null
    const { error: confirmError } = await admin.rpc('finish_task_refund_internal', { _id: request.id, _payment_id: request.payment_id, _currency: 'usd', _refunded_amount: refund.status === 'succeeded' ? Number(request.amount) : 0, _error: failure })
    return confirmError ? json({ error: 'Could not confirm refund' }, 500) : json({ ok: true })
  }
  const meta = Meta.safeParse(data.metadata ?? (data.checkout_configuration as Record<string, unknown> | undefined)?.metadata ?? (data.membership as Record<string, unknown> | undefined)?.metadata)
  if (!meta.success) return json({ ignored: true })
  try {
    if (meta.data.kind === 'task' && type === 'payment.succeeded' && meta.data.task_id) {
      const raw = data.total ?? data.final_amount ?? data.amount
      const amount = moneyAmount(raw)
      const currency = typeof raw === 'object' && raw !== null ? (raw as Record<string, unknown>).currency : data.currency
      if (amount === null || currency !== 'usd' || typeof data.id !== 'string' || !/^pay_[A-Za-z0-9]+$/.test(data.id)) return json({ error: 'Invalid payment confirmation' }, 400)
      const { error } = await admin.rpc('confirm_task_payment_internal', { _task_id: meta.data.task_id, _amount: amount, _reference: `whop:${data.id}`, _actor: null })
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
