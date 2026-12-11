import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors'
import { createClient } from 'npm:@supabase/supabase-js@2'
import { z } from 'npm:zod@3'
import { whop, whopKey, payoutOutcome } from '../_shared/whop-payouts.ts'
import { moneyAmount, refundMatches, type RefundRecord, type RefundRequest } from '../_shared/whop-refunds.ts'

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })
const Event = z.object({ type: z.string(), data: z.record(z.unknown()).default({}) })
const Meta = z.object({ kind: z.enum(['task', 'task_post', 'pro', 'payment_method', 'hourly_task']), task_id: z.string().uuid().optional(), post_id: z.string().uuid().optional(), user_id: z.string().uuid().optional() })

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
  if (['payout.created', 'payout.updated', 'payout.reversed', 'transfer.failed'].includes(type)) {
    const md = (data.metadata ?? {}) as Record<string, unknown>
    const byMeta = typeof md.payout_request_id === 'string' && /^[0-9a-f-]{36}$/i.test(md.payout_request_id) ? md.payout_request_id : null
    const q = admin.from('payout_requests').select('id,status,amount,worker_id,whop_payout_id,whop_transfer_id')
    const { data: request, error } = byMeta ? await q.eq('id', byMeta).maybeSingle() : typeof data.id === 'string' && type !== 'transfer.failed' ? await q.eq('whop_payout_id', data.id).maybeSingle() : { data: null, error: null }
    if (error) return json({ error: 'Could not read withdrawal' }, 500)
    if (!request || ['completed', 'failed'].includes(request.status)) return json({ ignored: true })
    if (type === 'transfer.failed') {
      const { error: e } = await admin.rpc('payout_finish_internal', { _id: request.id, _completed: false, _reason: 'Whop transfer failed; balance returned to wallet.' })
      return e ? json({ error: 'Could not update withdrawal' }, 500) : json({ ok: true })
    }
    const payoutId = typeof data.id === 'string' ? data.id : null
    if (request.whop_payout_id && payoutId && request.whop_payout_id !== payoutId) return json({ error: 'Payout mismatch' }, 400)
    const outcome = type === 'payout.reversed' ? 'failed' : payoutOutcome(data.status)
    if (outcome === 'completed') {
      const { error: e } = await admin.rpc('payout_finish_internal', { _id: request.id, _completed: true, _reason: null })
      return e ? json({ error: 'Could not update withdrawal' }, 500) : json({ ok: true })
    }
    if (outcome === 'processing') {
      if (!request.whop_payout_id && payoutId) await admin.rpc('payout_mark_processing_internal', { _id: request.id, _transfer_id: null, _payout_id: payoutId, _note: null })
      return json({ ok: true })
    }
    // Failed bank payout: funds return to the worker's Whop balance. Pull them back to the platform, then refund the wallet,
    // so the worker is never paid twice.
    const key = whopKey(), companyId = Deno.env.get('WHOP_COMPANY_ID')
    const { data: prof } = await admin.from('profiles').select('whop_account_id').eq('user_id', request.worker_id).maybeSingle()
    try {
      if (!key || !companyId || !prof?.whop_account_id) throw new Error('not configured')
      await whop('/transfers', key, { method: 'POST', headers: { 'Idempotency-Key': `wdr-${request.id}` }, body: JSON.stringify({ type: 'balance', amount: Number(request.amount), currency: 'usd', origin_id: prof.whop_account_id, destination_id: companyId, idempotence_key: `wdr-${request.id}`, notes: 'Failed withdrawal returned', metadata: { payout_return_id: request.id } }) })
      const { error: e } = await admin.rpc('payout_finish_internal', { _id: request.id, _completed: false, _reason: 'Bank payout failed; balance returned to wallet.' })
      return e ? json({ error: 'Could not update withdrawal' }, 500) : json({ ok: true })
    } catch {
      await admin.rpc('payout_mark_processing_internal', { _id: request.id, _transfer_id: null, _payout_id: payoutId, _note: 'Bank payout failed. The money is in your Whop payout balance; update your bank details on Whop and withdraw from there.' })
      return json({ ok: true })
    }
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
      const { error: receiptError } = await admin.rpc('record_task_receipt_internal', { _task_id: meta.data.task_id, _reference: `whop:${data.id}`, _amount: amount, _currency: 'usd' })
      if (receiptError) return json({ error: 'Could not record receipt' }, 500)
    } else if (meta.data.kind === 'task_post' && type === 'payment.succeeded' && meta.data.post_id) {
      // Pay first: this confirmed payment is what creates the task, already live.
      const raw = data.total ?? data.final_amount ?? data.amount
      const amount = moneyAmount(raw)
      const currency = typeof raw === 'object' && raw !== null ? (raw as Record<string, unknown>).currency : data.currency
      if (amount === null || currency !== 'usd' || typeof data.id !== 'string' || !/^pay_[A-Za-z0-9]+$/.test(data.id)) return json({ error: 'Invalid payment confirmation' }, 400)
      const { data: paidTask, error } = await admin.rpc('create_paid_task_internal', { _post_id: meta.data.post_id, _amount: amount, _reference: `whop:${data.id}` })
      if (error) { console.error('task post payment', error); return json({ error: 'Could not create task' }, 500) }
      if (!paidTask) return json({ error: 'Task not found' }, 500)
      const { error: receiptError } = await admin.rpc('record_task_receipt_internal', { _task_id: paidTask.id, _reference: `whop:${data.id}`, _amount: amount, _currency: 'usd' })
      if (receiptError) return json({ error: 'Could not record receipt' }, 500)
    } else if (meta.data.kind === 'payment_method' && meta.data.user_id && ['setup_intent.succeeded', 'payment_method.created'].includes(type)) {
      const { error } = await admin.rpc('confirm_payment_method_internal', { _user_id: meta.data.user_id, _on_file: true })
      if (error) { console.error('payment method', error); return json({ error: 'Could not update payment method' }, 500) }
      // Keep the saved card's references so approved hours on an hourly task can be charged to it later.
      const memberId = data.member_id ?? (data.member as Record<string, unknown> | undefined)?.id
      const methodId = type === 'payment_method.created' ? data.id : data.payment_method_id ?? (data.payment_method as Record<string, unknown> | undefined)?.id
      if (typeof memberId === 'string' && /^mber_[A-Za-z0-9]+$/.test(memberId) && typeof methodId === 'string' && /^payt_[A-Za-z0-9]+$/.test(methodId)) {
        const { error: saveError } = await admin.from('client_payment_methods').upsert({ user_id: meta.data.user_id, whop_member_id: memberId, whop_payment_method_id: methodId, updated_at: new Date().toISOString() })
        if (saveError) console.error('payment method reference', saveError.message)
      }
    } else if (meta.data.kind === 'hourly_task' && meta.data.task_id && type === 'payment.succeeded') {
      // Hourly task: this payment for the approved hours is what completes the task and credits the worker.
      const raw = data.total ?? data.final_amount ?? data.amount
      const amount = moneyAmount(raw)
      const currency = typeof raw === 'object' && raw !== null ? (raw as Record<string, unknown>).currency : data.currency
      if (amount === null || currency !== 'usd' || typeof data.id !== 'string' || !/^pay_[A-Za-z0-9]+$/.test(data.id)) return json({ error: 'Invalid payment confirmation' }, 400)
      const { error } = await admin.rpc('settle_hourly_task_internal', { _task_id: meta.data.task_id, _amount: amount, _reference: `whop:${data.id}` })
      if (error) { console.error('hourly payment', error.message); return json({ error: 'Could not confirm' }, 500) }
      const { error: receiptError } = await admin.rpc('record_task_receipt_internal', { _task_id: meta.data.task_id, _reference: `whop:${data.id}`, _amount: amount, _currency: 'usd' })
      if (receiptError) return json({ error: 'Could not record receipt' }, 500)
    } else if (meta.data.kind === 'hourly_task' && meta.data.task_id && ['payment.failed', 'payment.requires_action'].includes(type)) {
      // The saved card was refused or needs the client: they pay from their dashboard instead.
      const { error } = await admin.rpc('fail_hourly_charge_internal', { _task_id: meta.data.task_id })
      if (error) { console.error('hourly payment failure', error.message); return json({ error: 'Could not update' }, 500) }
    } else if (meta.data.kind === 'pro' && meta.data.user_id) {
      const updated = type === 'membership.updated' ? String(data.status ?? '') : ''
      const active = ['payment.succeeded', 'membership.activated', 'membership.went_valid'].includes(type) || ['active', 'trialing', 'canceling'].includes(updated)
      const inactive = ['membership.deactivated', 'membership.went_invalid'].includes(type) || ['canceled', 'expired', 'completed'].includes(updated)
      // Remember which Whop membership backs Pro so the account owner can see and cancel it in Settings.
      const membershipId = type.startsWith('membership.') ? data.id : data.membership_id ?? (data.membership as Record<string, unknown> | undefined)?.id
      if (active && typeof membershipId === 'string' && /^mem_[A-Za-z0-9]+$/.test(membershipId)) await admin.from('profiles').update({ whop_membership_id: membershipId }).eq('user_id', meta.data.user_id)
      if (active || inactive) {
        const { error } = await admin.rpc('confirm_pro_payment_internal', { _user_id: meta.data.user_id, _active: active })
        if (error) { console.error('pro', error); return json({ error: 'Could not update plan' }, 500) }
      }
    }
    return json({ ok: true })
  } catch (e) { console.error(e); return json({ error: 'Failed' }, 500) }
})
