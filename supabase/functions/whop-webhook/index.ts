import { matchesProPayment, membershipPlan, proAccess } from '../_shared/pro-promotion.ts'
import { membershipOwnershipError } from '../_shared/whop-clearance.ts'
import { liveMoneyError, liveRecordError } from '../_shared/whop-live.ts'
import { verifyWhopSignature, webhookRoute } from '../_shared/whop-signature.ts'
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors'
import { createClient } from 'npm:@supabase/supabase-js@2'
import { z } from 'npm:zod@3'
import { whop, whopKey } from '../_shared/whop-payouts.ts'
import { handlePayoutEvent, payoutStore, whopProvider, StoreError, type Withdrawal } from '../_shared/payout-flow.ts'
import { WHOP_MODE } from '../_shared/whop-env.ts'
import { moneyAmount, refundMatches, type RefundRecord, type RefundRequest } from '../_shared/whop-refunds.ts'
import { ACCOUNT_EVENTS, DISPUTE_EVENTS, isSafetyEvent, handleWhopSafetyEvent } from '../_shared/whop-safety-events.ts'

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })
const Event = z.object({ type: z.string().min(1).max(120), account_id: z.string().optional(), company_id: z.string().optional(), api_version: z.literal('v1').optional(), timestamp: z.string().datetime().optional(), data: z.record(z.unknown()).default({}) })
const Meta = z.object({ kind: z.enum(['task', 'task_post', 'pro', 'payment_method', 'hourly_task', 'extra_charge']), task_id: z.string().uuid().optional(), post_id: z.string().uuid().optional(), user_id: z.string().uuid().optional(), hourly_payment_id: z.string().uuid().optional(), charge_id: z.string().uuid().optional() })

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405)
  const route = webhookRoute(req.url)
  if (!route) return json({ error: 'Invalid delivery route' }, 400)
  const secret = Deno.env.get(route === 'child' ? 'WHOP_CHILD_WEBHOOK_SECRET' : 'WHOP_WEBHOOK_SECRET')
  if (route === 'child' && secret === Deno.env.get('WHOP_WEBHOOK_SECRET')) return json({ error: 'Separate signing key required' }, 503)
  if (!secret) return json({ error: 'Not configured' }, 503)
  const body = await req.text()
  if (!(await verifyWhopSignature(req, body, secret))) return json({ error: 'Invalid signature' }, 401)
  const parsed = Event.safeParse(await Promise.resolve().then(() => JSON.parse(body)).catch(() => null))
  if (!parsed.success) return json({ error: 'Invalid event' }, 400)
  const { type, data } = parsed.data
  const backendUrl = Deno.env.get('SUPABASE_URL'), serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  if (!backendUrl || !serviceKey) return json({ error: 'Not configured' }, 503)
  const admin = createClient(backendUrl, serviceKey)
  const companyId = Deno.env.get('WHOP_COMPANY_ID')
  if (!companyId) return json({ error: 'Not configured' }, 503)
  const scope = parsed.data.account_id ?? parsed.data.company_id
  if (route === 'child' && (!scope || scope === companyId)) return json({ error: 'Child account required' }, 400)
  if (parsed.data.account_id && parsed.data.company_id && parsed.data.account_id !== parsed.data.company_id) return json({ error: 'Conflicting account identity' }, 400)
  const payoutEvent = type.startsWith('payout.') || type.startsWith('transfer.')
  if (scope !== companyId) {
    if ((!payoutEvent && !ACCOUNT_EVENTS.includes(type)) || !scope) return json({ error: 'Unrecognised production account' }, 400)
    const { data: worker, error } = await admin.from('profiles').select('user_id').eq('whop_account_id',scope).eq('whop_account_environment','live').eq('whop_live_account_confirmed',true).maybeSingle()
    if (error) return json({ error: 'Account lookup failed' }, 500)
    if (!worker) return json({ ignored: true, reason: 'Unknown child account' })
  }
  const supported = ['payment.succeeded','payment.failed','payment.requires_action','setup_intent.succeeded','payment_method.created','membership.activated','membership.deactivated','membership.updated','membership.cancel_at_period_end_changed','membership.went_valid','membership.went_invalid','refund.created','refund.updated','payout.created','payout.updated','payout.reversed','withdrawal.created','withdrawal.updated','withdrawal.reversed','transfer.failed','transfer.completed',...ACCOUNT_EVENTS,...DISPUTE_EVENTS]
  if (!supported.includes(type)) return json({ ignored: true })
  const eventId = req.headers.get('webhook-id')!
  const digest = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(body))), b=>b.toString(16).padStart(2,'0')).join('')
  // Queued events are never replayed by a retry or by opening the money gate.
  const { data: queued, error: inboxError } = await admin.from('whop_webhook_inbox').select('body_hash').eq('event_id', eventId).maybeSingle()
  if (inboxError) return json({ error: 'Could not inspect durable inbox' }, 500)
  if (queued) return queued.body_hash === digest ? json({ queued: true, manual_review: true, duplicate: true }) : json({ error: 'Event identity conflict' }, 409)
  if (!isSafetyEvent(type) && await liveMoneyError(admin)) {
    const { error } = await admin.rpc('queue_whop_event', { _id: eventId, _type: type, _hash: digest, _payload: parsed.data, _timestamp: parsed.data.timestamp ?? null })
    return error ? json({ error: 'Could not preserve authenticated event' }, 500) : json({ queued: true, manual_review: true })
  }
  const { data: claimed, error: claimError } = await admin.rpc('claim_whop_event',{ _id:eventId,_type:type,_timestamp:parsed.data.timestamp ?? null,_hash:digest })
  if (claimError) return json({ error: 'Could not claim event' }, 500)
  if (!claimed) {
    const { data: receipt } = await admin.from('whop_event_receipts').select('state').eq('event_id',eventId).maybeSingle()
    return receipt?.state === 'processed' ? json({ duplicate:true }) : json({ error:'Event is already processing; retry later' },503)
  }
  const done = async (value: unknown, status=200) => {
    const { error } = await admin.rpc('finish_whop_event',{_id:eventId,_ok:status>=200 && status<300})
    return error ? json({error:'Could not finish event'},500) : json(value,status)
  }
  if (isSafetyEvent(type)) {
    try { const result = await handleWhopSafetyEvent(type, data, scope!, companyId, admin as unknown as Parameters<typeof handleWhopSafetyEvent>[4], whop, Deno.env.get('WHOP_API_KEY'), whopKey()); return done(result.body, result.status); }
    catch { return done({ error: 'Provider safety update requires retry or financial review' }, 503); }
  }
  const locked = await liveMoneyError(admin)
  if (locked) return done({ error: locked },503)
  if (['refund.created', 'refund.updated'].includes(type)) {
    const billingKey = Deno.env.get('WHOP_API_KEY');
    if (!billingKey || typeof data.id !== 'string' || !/^rf_[A-Za-z0-9]+$/.test(data.id)) return done({ error: 'Refund reference requires verification' }, 400);
    let refund: RefundRecord;
    try { refund = await whop(`/refunds/${encodeURIComponent(data.id)}`, billingKey) as RefundRecord; } catch { return done({ error: 'Authoritative refund lookup requires retry' }, 503); }
    const requestId = refund.metadata?.refund_request_id
    if (typeof requestId !== 'string') {
      // Subscription refunds have no project refund request. Never change a worker ledger for these.
      if (refund.id !== data.id || !/^pay_[A-Za-z0-9]+$/.test(refund.payment_id)) return done({ ignored: true })
      try {
        const original = await whop('/payments/' + refund.payment_id, billingKey)
        if (original.id !== refund.payment_id || original.account_id !== companyId) return done({ error: 'Refund ownership mismatch' }, 409)
        if (original.metadata?.kind !== 'pro') return done({ ignored: true })
        const { error } = await admin.rpc('record_whop_company_review', {
          _reference: 'provider:' + refund.id, _reason: 'Client Pro refund requires company review. Access follows provider membership status.'
        })
        return error ? done({ error: 'Refund review requires retry' }, 503) : done({ ok: true, company_review: true })
      } catch { return done({ error: 'Refund payment lookup requires retry' }, 503) }
    }
    const { data: request, error } = await admin.from('task_refunds').select('id,payment_id,amount,status,financial_environment').eq('id', requestId).maybeSingle()
    if (error) return done({ error: 'Could not read refund' }, 500)
    if (request?.financial_environment !== 'live') return done({ignored:true,reason:'Historical refund quarantined'});
    if (!request || !refundMatches(refund, request as RefundRequest)) return done({ error: 'Refund mismatch' }, 400)
    const failure = ['failed', 'canceled', 'requires_action'].includes(refund.status) ? 'Whop refund failed or needs attention.' : null
    const { error: confirmError } = await admin.rpc('finish_task_refund_internal', { _id: request.id, _payment_id: request.payment_id, _currency: 'usd', _refunded_amount: refund.status === 'succeeded' ? Number(request.amount) : 0, _error: failure })
    return confirmError ? done({ error: 'Could not confirm refund' }, 500) : done({ ok: true })
  }
  if (['payout.created', 'payout.updated', 'payout.reversed', 'withdrawal.created', 'withdrawal.updated', 'withdrawal.reversed', 'transfer.failed', 'transfer.completed'].includes(type)) {
    // Every rule (permitted status changes, duplicates, late reversals, recovery before any wallet return) lives in payout-flow.ts.
    const key = whopKey(), companyId = Deno.env.get('WHOP_COMPANY_ID')
    if (!key || !companyId) return done({ error: 'Not configured' }, 503)
    const cols = 'id,status,amount,worker_id,requested_at,whop_transfer_id,whop_payout_id,recovery_transfer_id,wallet_restored_at,financial_environment'
    try {
      const result = await handlePayoutEvent(type.replace(/^withdrawal\./, 'payout.'), data, {
        provider: whopProvider((path, init) => whop(path, key, init), companyId),
        store: payoutStore((fn, args) => admin.rpc(fn, args)),
        find: async by => {
          const q = admin.from('payout_requests').select(cols).eq('financial_environment','live')
          const safe = by.transferId && /^[A-Za-z0-9_]+$/.test(by.transferId) ? by.transferId : null
          const r = by.id ? await q.eq('id', by.id).maybeSingle() : by.payoutId ? await q.eq('whop_payout_id', by.payoutId).maybeSingle()
            : safe ? await q.or(`whop_transfer_id.eq.${safe},recovery_transfer_id.eq.${safe}`).maybeSingle() : { data: null, error: null }
          if (r.error) throw new StoreError('Could not read withdrawal')
          return r.data as Withdrawal | null
        },
        accountFor: async workerId => {
          const { data: prof, error } = await admin.from('profiles').select('whop_account_id,whop_account_environment,whop_live_account_confirmed').eq('user_id', workerId).maybeSingle()
          if (error) throw new StoreError('Could not read payout account')
          return prof?.whop_account_environment === WHOP_MODE && prof.whop_live_account_confirmed ? prof.whop_account_id : null
        },
      })
      return done(result.body, result.http)
    } catch (e) {
      // A failed database write or Whop lookup: answer with an error so Whop delivers the event again.
      console.error('payout event', type, e instanceof Error ? e.message : 'failed')
      return done({ error: 'Could not update withdrawal' }, 500)
    }
  }
  if (type.startsWith('membership.')) {
    const billingKey = Deno.env.get('WHOP_API_KEY');
    if (!billingKey || typeof data.id !== 'string' || !/^mem_[A-Za-z0-9]+$/.test(data.id)) return done({ error: 'Membership reference requires verification' }, 400);
    try { const current = await whop(`/memberships/${encodeURIComponent(data.id)}`, billingKey); data.metadata = current.metadata; }
    catch { return done({ error: 'Authoritative membership lookup requires retry' }, 503); }
  }
  const meta = Meta.safeParse(data.metadata ?? (data.checkout_configuration as Record<string, unknown> | undefined)?.metadata ?? (data.membership as Record<string, unknown> | undefined)?.metadata)
  if (!meta.success) return done({ ignored: true })
  try {
    const target = meta.data.hourly_payment_id ?? meta.data.charge_id ?? meta.data.post_id ?? meta.data.task_id
    const table = meta.data.hourly_payment_id ? 'hourly_payments' : meta.data.charge_id ? 'task_extra_charge_payments' : meta.data.post_id ? 'pending_task_posts' : 'tasks'
    if (target && await liveRecordError(admin,table,target)) return done({ignored:true,reason:'Historical financial record quarantined'})
    let paidPro: Record<string, unknown> | undefined
    if (type.startsWith('payment.')) {
      const key = Deno.env.get('WHOP_API_KEY')
      if (!key || typeof data.id !== 'string' || !/^pay_[A-Za-z0-9]+$/.test(data.id)) return done({error:'Invalid payment reference'},400)
      const payment = await whop(`/payments/${encodeURIComponent(data.id)}`,key)
      const authoritativeMeta = Meta.safeParse(payment.metadata ?? payment.checkout_configuration?.metadata ?? payment.membership?.metadata);
      if (!authoritativeMeta.success || Object.entries(meta.data).some(([key,value]) => authoritativeMeta.data[key as keyof typeof authoritativeMeta.data] !== value)) return done({error:'Payment metadata mismatch'},400);
      if (payment.account_id !== companyId || payment.currency !== 'usd') return done({error:'Payment ownership or currency mismatch'},400)
      if (type==='payment.succeeded') {
        if (meta.data.kind === 'pro') paidPro = payment
        if (payment.status !== 'paid') return done({error:'Payment is not confirmed paid'},409)
        const received=moneyAmount(payment.total), eventAmount=moneyAmount(data.total ?? data.amount_charged ?? data.final_amount ?? data.amount)
        if (received===null || eventAmount===null || Math.round(received*100)!==Math.round(eventAmount*100)) return done({error:'Payment amount mismatch'},400)
        if (target) { const {error} = await admin.rpc('claim_whop_payment',{_reference:`whop:${data.id}`,_kind:meta.data.kind,_id:target}); if(error) return done({error:'Payment reference needs reconciliation'},409) }
      } else if (payment.status==='paid' || (meta.data.kind !== 'pro' && !['failed','canceled','requires_action'].includes(payment.status))) return done({ignored:true,reason:'Out-of-order payment failure'})
    }
    if (meta.data.kind === 'extra_charge' && type === 'payment.succeeded' && meta.data.charge_id) {
      const raw = data.total ?? data.amount_charged ?? data.final_amount ?? data.amount
      const amount = moneyAmount(raw)
      const currency = typeof raw === 'object' && raw !== null ? (raw as Record<string, unknown>).currency : data.currency
      const checkoutId = data.checkout_configuration_id ?? (data.checkout_configuration as Record<string, unknown> | undefined)?.id
      if (amount === null || currency !== 'usd' || typeof data.id !== 'string' || !/^pay_[A-Za-z0-9]+$/.test(data.id) || typeof checkoutId !== 'string') return done({ error: 'Invalid extra payment confirmation' }, 400)
      const { error } = await admin.rpc('settle_extra_charge_internal', { _charge_id: meta.data.charge_id, _amount: amount, _reference: `whop:${data.id}`, _checkout_id: checkoutId, _currency: currency })
      if (error) { console.error('extra payment', error.message); return done({ error: 'Could not confirm extra payment' }, 500) }
    } else if (meta.data.kind === 'task' && type === 'payment.succeeded' && meta.data.task_id) {
      const raw = data.total ?? data.final_amount ?? data.amount
      const amount = moneyAmount(raw)
      const currency = typeof raw === 'object' && raw !== null ? (raw as Record<string, unknown>).currency : data.currency
      if (amount === null || currency !== 'usd' || typeof data.id !== 'string' || !/^pay_[A-Za-z0-9]+$/.test(data.id)) return done({ error: 'Invalid payment confirmation' }, 400)
      const { error } = await admin.rpc('confirm_task_payment_internal', { _task_id: meta.data.task_id, _amount: amount, _reference: `whop:${data.id}`, _actor: null })
      if (error) { console.error('task payment', error); return done({ error: 'Could not confirm' }, 500) }
      const { error: receiptError } = meta.data.hourly_payment_id ? { error: null } : await admin.rpc('record_task_receipt_internal', { _task_id: meta.data.task_id, _reference: `whop:${data.id}`, _amount: amount, _currency: 'usd' })
      if (receiptError) return done({ error: 'Could not record receipt' }, 500)
    } else if (meta.data.kind === 'task_post' && type === 'payment.succeeded' && meta.data.post_id) {
      // Pay first: this confirmed payment is what creates the task, already live.
      const raw = data.total ?? data.final_amount ?? data.amount
      const amount = moneyAmount(raw)
      const currency = typeof raw === 'object' && raw !== null ? (raw as Record<string, unknown>).currency : data.currency
      if (amount === null || currency !== 'usd' || typeof data.id !== 'string' || !/^pay_[A-Za-z0-9]+$/.test(data.id)) return done({ error: 'Invalid payment confirmation' }, 400)
      const { data: paidTask, error } = await admin.rpc('create_paid_task_internal', { _post_id: meta.data.post_id, _amount: amount, _reference: `whop:${data.id}` })
      if (error) { console.error('task post payment', error); return done({ error: 'Could not create task' }, 500) }
      if (!paidTask) return done({ error: 'Task not found' }, 500)
      const { error: receiptError } = await admin.rpc('record_task_receipt_internal', { _task_id: paidTask.id, _reference: `whop:${data.id}`, _amount: amount, _currency: 'usd' })
      if (receiptError) return done({ error: 'Could not record receipt' }, 500)
    } else if (meta.data.kind === 'payment_method' && meta.data.user_id && ['setup_intent.succeeded', 'payment_method.created'].includes(type)) {
      const { error } = await admin.rpc('confirm_payment_method_internal', { _user_id: meta.data.user_id, _on_file: true })
      if (error) { console.error('payment method', error); return done({ error: 'Could not update payment method' }, 500) }
      // Keep the saved card's references so approved hours on an hourly task can be charged to it later.
      const memberId = data.member_id ?? (data.member as Record<string, unknown> | undefined)?.id
      const methodId = type === 'payment_method.created' ? data.id : data.payment_method_id ?? (data.payment_method as Record<string, unknown> | undefined)?.id
      if (typeof memberId === 'string' && /^mber_[A-Za-z0-9]+$/.test(memberId) && typeof methodId === 'string' && /^payt_[A-Za-z0-9]+$/.test(methodId)) {
        const { error: saveError } = await admin.from('client_payment_methods').upsert({ user_id: meta.data.user_id, whop_member_id: memberId, whop_payment_method_id: methodId, updated_at: new Date().toISOString() })
        if (saveError) { console.error('payment method reference', saveError.message); return done({ error: 'Could not save payment method' }, 500) }
      }
    } else if (meta.data.kind === 'hourly_task' && meta.data.task_id && type === 'payment.succeeded') {
      // Hourly task: this payment for the approved hours is what completes the task and credits the worker.
      const raw = data.total ?? data.final_amount ?? data.amount
      const amount = moneyAmount(raw)
      const currency = typeof raw === 'object' && raw !== null ? (raw as Record<string, unknown>).currency : data.currency
      if (amount === null || currency !== 'usd' || typeof data.id !== 'string' || !/^pay_[A-Za-z0-9]+$/.test(data.id)) return done({ error: 'Invalid payment confirmation' }, 400)
      const { error } = meta.data.hourly_payment_id ? await admin.rpc('settle_hourly_payment', { _id: meta.data.hourly_payment_id, _amount: amount, _reference: `whop:${data.id}` }) : await admin.rpc('settle_hourly_task_internal', { _task_id: meta.data.task_id, _amount: amount, _reference: `whop:${data.id}` })
      if (error) { console.error('hourly payment', error.message); return done({ error: 'Could not confirm' }, 500) }
      const { error: receiptError } = meta.data.hourly_payment_id ? { error: null } : await admin.rpc('record_task_receipt_internal', { _task_id: meta.data.task_id, _reference: `whop:${data.id}`, _amount: amount, _currency: 'usd' })
      if (receiptError) return done({ error: 'Could not record receipt' }, 500)
    } else if (meta.data.kind === 'hourly_task' && meta.data.task_id && ['payment.failed', 'payment.requires_action'].includes(type)) {
      // The saved card was refused or needs the client: they pay from their dashboard instead.
      const { error } = meta.data.hourly_payment_id ? await admin.rpc('fail_hourly_payment', { _id: meta.data.hourly_payment_id }) : await admin.rpc('fail_hourly_charge_internal', { _task_id: meta.data.task_id })
      if (error) { console.error('hourly payment failure', error.message); return done({ error: 'Could not update' }, 500) }
    } else if (meta.data.kind === 'pro' && meta.data.user_id) {
      const membershipId = type.startsWith('membership.') ? data.id : data.membership_id ?? (data.membership as Record<string, unknown> | undefined)?.id ?? paidPro?.membership_id
      const key = Deno.env.get('WHOP_API_KEY')
      if (!key || typeof membershipId!=='string' || !/^mem_[A-Za-z0-9]+$/.test(membershipId)) return done({error:'Live Pro membership configuration requires verification'},503)
      const current = await whop(`/memberships/${encodeURIComponent(membershipId)}`,key)
      const userId = meta.data.user_id
      const { data: profile, error: lookupError } = await admin.from('profiles')
        .select('plan,whop_membership_id').eq('user_id', userId).single()
      if (lookupError || !profile) return done({ error: 'Could not verify subscription owner' }, 503)
      const planId = membershipPlan(current, profile.whop_membership_id, Deno.env.get('WHOP_PRO_PLAN_ID'))
      if (!planId || current.id !== membershipId || membershipOwnershipError(current, companyId, planId, userId)) {
        return done({ error: 'Subscription ownership or plan mismatch' }, 400)
      }
      if (type === 'payment.succeeded' && (!paidPro || paidPro.variant_id !== planId ||
          !matchesProPayment(paidPro, data.id, membershipId, profile.whop_membership_id))) {
        return done({ error: 'Pro payment and membership do not match' }, 409)
      }
      const active = proAccess(current.status)
      if (profile.whop_membership_id && profile.whop_membership_id !== membershipId) {
        return done({ error: 'Different subscription requires review' }, 409)
      }
      // Only an independently verified successful payment can establish a new binding.
      if (!profile.whop_membership_id) {
        if (type !== 'payment.succeeded' || active === false) return done({ ignored: true })
        if (!active) return done({ error: 'Awaiting active membership confirmation' }, 503)
        const { data: role, error: roleError } = await admin.rpc('active_role', { _user_id: userId })
        if (roleError || role !== 'client' || profile.plan !== 'free') return done({ error: 'Client subscription requires review' }, 409)
        const { data: linked, error: memberError } = await admin.from('profiles')
          .update({ whop_membership_id: membershipId }).eq('user_id', userId)
          .eq('plan', 'free').is('whop_membership_id', null).select('user_id').maybeSingle()
        if (memberError || !linked) return done({ error: 'Could not link subscription' }, 409)
      }
      if (active !== null && (active ? profile.plan !== 'pro' : profile.plan === 'pro')) {
        const { error } = await admin.rpc('confirm_pro_payment_internal', { _user_id: meta.data.user_id, _active: active })
        if (error) { console.error('pro', error); return done({ error: 'Could not update plan' }, 500) }
      }
    }
    return done({ ok: true })
  } catch (e) { console.error('Whop event processing failed'); return done({ error: 'Failed' }, 500) }
})
