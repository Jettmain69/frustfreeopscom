import { checkoutFailure } from '../_shared/whop-checkout-error.ts'
import { liveRecordError, moneyStartError } from '../_shared/whop-live.ts'
import { sessionAccessError } from '../_shared/session-access.ts'
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors'
import { WHOP_API_BASE } from '../_shared/whop-env.ts'
import { createClient } from 'npm:@supabase/supabase-js@2'
import { z } from 'npm:zod@3'

// Hourly tasks are paid at the end: the client approves the reported hours, then the saved card is charged for them.
// If the saved card cannot be charged from here, the client is sent to a Whop payment page for the same amount.
const Body = z.object({ task_id: z.string().uuid(), payment_id: z.string().uuid().optional(), app_origin: z.string().url().optional() })
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })
const allowedOrigin = (o?: string) => o && (/^https:\/\/(www\.)?frustfreeops\.com$/.test(o) || /^https:\/\/[a-z0-9-]+\.lovable\.app$/.test(o)) ? o : 'https://frustfreeops.com'
const VERSION = '2026-11-25'

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  try {
    const auth = req.headers.get('Authorization')
    if (!auth?.startsWith('Bearer ')) return json({ error: 'Unauthorized' }, 401)
    const url = Deno.env.get('SUPABASE_URL')!
    const userClient = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, { global: { headers: { Authorization: auth } } })
    const { data: claims, error: authError } = await userClient.auth.getClaims(auth.slice(7))
    if (authError || !claims?.claims?.sub) return json({ error: 'Unauthorized' }, 401)
    const sessionError = await sessionAccessError(userClient)
    if (sessionError) return json({ error: sessionError }, 401)
    const userId = claims.claims.sub as string
    const parsed = Body.safeParse(await req.json())
    if (!parsed.success) return json({ error: 'Invalid request' }, 400)
    const safety = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '');
    const locked = await moneyStartError(safety, userId); if (locked) return json({ error: locked }, 503);
    const historical = await liveRecordError(safety, 'tasks', parsed.data.task_id); if (historical) return json({ error: historical }, 409);
    const key = Deno.env.get('WHOP_API_KEY'); const companyId = Deno.env.get('WHOP_COMPANY_ID')
    if (!key || !companyId) return json({ error: 'Payments are not configured yet.' }, 503)
    const taskId = parsed.data.task_id
    const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
    let paymentId = parsed.data.payment_id
    if (!paymentId) {
      const { error: approveError } = await userClient.rpc('approve_hourly_hours', { _task_id: taskId })
      if (approveError) return json({ error: approveError.message }, 409)
      const { data: rows, error: findError } = await admin.from('hourly_payments').select('id').eq('task_id',taskId).neq('state','paid').order('created_at').limit(1)
      if (findError) return json({ error: 'Could not find the approved payment.' }, 500)
      paymentId = rows?.[0]?.id
    }
    if (paymentId) {
      const { data: due, error: dueError } = await admin.from('hourly_payments').select('amount,client_fee').eq('id', paymentId).maybeSingle()
      if (dueError || !due) return json({ error: 'Could not find the approved payment.' }, 500)
      const overLimit = await moneyStartError(safety, userId, Math.round((Number(due.amount) + Number(due.client_fee ?? 0)) * 100) / 100)
      if (overLimit) return json({ error: overLimit }, 503)
    }
    const { data: step, error: stepError } = paymentId
      ? await admin.rpc('begin_hourly_payment', { _id: paymentId, _user: userId })
      : await admin.rpc('begin_hourly_charge_internal', { _task_id: taskId, _client_id: userId })
    if (stepError || !step) return json({ error: 'Could not start this payment.' }, 409)
    const s = step as { state: string; title?: string; total?: number; attempt?: number; member_id?: string; payment_method_id?: string; task_id?:string; user_id?:string }
    if (s.state === 'client_action') return json({ state: 'client_action' })
    if (s.state === 'paid' || s.state === 'processing') return json({ state: s.state })
    const total = Math.round(Number(s.total) * 100) / 100
    const variant = { account_id: companyId, currency: 'usd', initial_price: total, billing_type: 'one_time', title: `Hours: ${String(s.title).slice(0, 23)}`, force_create_new_plan: true }
    const metadata = { kind: 'hourly_task', task_id: s.task_id ?? taskId, user_id: s.user_id ?? userId, ...(paymentId ? { hourly_payment_id: paymentId } : {}) }
    const headers = { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json', 'Api-Version-Date': VERSION }
    if (s.state === 'charge') {
      const res = await fetch(`${WHOP_API_BASE}/payments`, { method: 'POST', headers: { ...headers, 'Idempotency-Key': `hourly-${paymentId ?? taskId}-${s.attempt}` },
        body: JSON.stringify({ account_id: companyId, member_id: s.member_id, payment_method_id: s.payment_method_id, off_session: true, variant, metadata }) })
      if (res.ok) return json({ state: 'processing' })
      // A 5xx, timeout or conflict is an unknown charge outcome. Keep it processing; never create a second checkout.
      if (![400,401,402,403,404,405,410,413,415,422,429].includes(res.status)) { await res.body?.cancel(); return json({ state: 'processing' }); }
      // Never log the response body: it can hold buyer details.
      console.error(`Whop saved-card charge failed [${res.status}]`)
      await res.body?.cancel()
      const { error: failError } = paymentId ? await admin.rpc('fail_hourly_payment', { _id: paymentId }) : await admin.rpc('fail_hourly_charge_internal', { _task_id: taskId })
      // Without this record the task would stay "processing" and offer no way to pay, so stop here rather than report a payment page.
      if (failError) { console.error('hourly charge failure', failError.message); return json({ error: 'The card could not be charged and the task could not be updated. Please try again.' }, 500) }
    }
    if (s.user_id && s.user_id !== userId) return json({ state: 'client_action' })
    const res = await fetch(`${WHOP_API_BASE}/checkout_configurations`, { method: 'POST', headers: { ...headers, 'Idempotency-Key': `hourly-checkout-${paymentId ?? taskId}` },
      body: JSON.stringify({ account_id: companyId, mode: 'payment', variant, metadata, redirect_url: `${allowedOrigin(parsed.data.app_origin)}/dashboard?task=${s.task_id ?? taskId}&panel=hours` }) })
    if (!res.ok) { const failure = checkoutFailure(res.status, await res.text(), 'Could not start the payment.'); console.error(failure.log); return json({ error: failure.message }, 502) }
    const data = await res.json()
    if (!data?.purchase_url) return json({ error: 'Could not start the payment.' }, 502)
    return json({ state: 'checkout', url: data.purchase_url })
  } catch (e) {
    console.error(e instanceof Error ? e.message : 'hourly charge failed')
    return json({ error: 'Could not start the payment.' }, 500)
  }
})
