import { liveRecordError, moneyStartError } from '../_shared/whop-live.ts'
import { sessionAccessError } from '../_shared/session-access.ts'
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors'
import { WHOP_API_BASE } from '../_shared/whop-env.ts'
import { createClient } from 'npm:@supabase/supabase-js@2'
import { z } from 'npm:zod@3'
import { extraChargeCheckout } from '../_shared/extra-charge-checkout.ts'
import { activeFfo49, ffo49ProviderError, proPlanError, withFfo49 } from '../_shared/pro-promotion.ts'
import { whopRequest } from '../_shared/whop-refunds.ts'
import { proTestOpen, readProTest } from '../_shared/pro-test.ts'
import { findProMembership } from '../_shared/pro-membership.ts'

// Set only after the production variant and existing pricing have been verified.
const PRO_PLAN_ID = Deno.env.get('WHOP_PRO_PLAN_ID')
const Body = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('task'), task_id: z.string().uuid(), app_origin: z.string().url().optional() }),
  z.object({ kind: z.literal('task_post'), post_id: z.string().uuid(), app_origin: z.string().url().optional() }),
  z.object({ kind: z.literal('extra_charge'), charge_id: z.string().uuid(), app_origin: z.string().url().optional() }),
  z.object({ kind: z.literal('pro'), app_origin: z.string().url().optional() }),
  z.object({ kind: z.literal('payment_method'), app_origin: z.string().url().optional() }),
])
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })
const allowedOrigin = (o?: string) => o && (/^https:\/\/(www\.)?frustfreeops\.com$/.test(o) || /^https:\/\/[a-z0-9-]+\.lovable\.app$/.test(o) || /^http:\/\/localhost:\d+$/.test(o)) ? o : 'https://frustfreeops.com'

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
    if (!parsed.success) return json({ error: parsed.error.flatten().fieldErrors }, 400)
    const safety = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '');
    const locked = await moneyStartError(safety, userId);
    if (locked && !(parsed.data.kind === 'pro' && proTestOpen(readProTest(Deno.env.get('WHOP_PRO_TEST')), userId))) return json({ error: locked }, 503);
    const key = Deno.env.get('WHOP_API_KEY'); const companyId = Deno.env.get('WHOP_COMPANY_ID')
    if (!key || !companyId) return json({ error: 'Payments are not configured yet.' }, 503)
    if ('task_id' in parsed.data || 'post_id' in parsed.data || 'charge_id' in parsed.data) {
      const table = 'post_id' in parsed.data ? 'pending_task_posts' : 'charge_id' in parsed.data ? 'task_extra_charges' : 'tasks';
      const id = 'post_id' in parsed.data ? parsed.data.post_id : 'charge_id' in parsed.data ? parsed.data.charge_id : parsed.data.task_id;
      const historical = await liveRecordError(safety, table, id); if (historical) return json({ error: historical }, 409);
    }
    const origin = allowedOrigin(parsed.data.app_origin)
    let payload: Record<string, unknown>
    const apiVersion = '2026-11-25'
    let extraChargeId: string | undefined
    let idempotencyKey: string | undefined
    if (parsed.data.kind === 'extra_charge') {
      const safeOrigin = origin.startsWith('https://') ? origin : 'https://frustfreeops.com'
      const { data: payment, error } = await userClient.rpc('prepare_extra_charge_checkout', { _charge_id: parsed.data.charge_id, _origin: safeOrigin })
      if (error || !payment) return json({ error: error?.message ?? 'Extra charge not found.' }, 409)
      if (payment.checkout_url) return json({ url: payment.checkout_url })
      extraChargeId = payment.charge_id
      idempotencyKey = `extra-charge:${extraChargeId}`
      payload = extraChargeCheckout(payment, companyId)
    } else if (parsed.data.kind === 'task') {
      const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
      const { data: task, error } = await admin.from('tasks').select('id, client_id, status, approved_price, platform_fee, protection_fee, title').eq('id', parsed.data.task_id).maybeSingle()
      if (error) throw error
      if (!task || task.client_id !== userId) return json({ error: 'Task not found' }, 404)
      if (task.status !== 'payment_due') return json({ error: 'This task is not awaiting payment.' }, 409)
      const total = Math.round((Number(task.approved_price) + Number(task.platform_fee ?? 0) + Number(task.protection_fee ?? 0)) * 100) / 100
      payload = { account_id: companyId, mode: 'payment', variant: { account_id: companyId, currency: 'usd', initial_price: total, billing_type: 'one_time', title: `Task: ${String(task.title).slice(0, 24)}`, force_create_new_plan: true }, metadata: { kind: 'task', task_id: task.id, user_id: userId }, redirect_url: `${origin}/dashboard?paid=${task.id}` }
    } else if (parsed.data.kind === 'task_post') {
      // Pay first: the task itself is created by the webhook only once this payment succeeds.
      const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
      const { data: post, error } = await admin.from('pending_task_posts').select('id, client_id, status, price, platform_fee, title, blueprint_status, blueprint_reviewed_at').eq('id', parsed.data.post_id).maybeSingle()
      if (error) throw error
      if (!post || post.client_id !== userId) return json({ error: 'Task not found' }, 404)
      if (post.status !== 'awaiting_payment') return json({ error: 'This task has already been paid for.' }, 409)
      // Owner's rule: a task that qualifies for milestones is paid only after its plan exists and the client reviewed it.
      const { data: needsPlan } = await admin.rpc('milestone_eligible', { _price: post.price })
      if (needsPlan && (post.blueprint_status !== 'generated' || !post.blueprint_reviewed_at)) return json({ error: 'Review the milestone plan before paying. If no plan could be prepared, edit the task details first.' }, 409)
      const total = Math.round((Number(post.price) + Number(post.platform_fee)) * 100) / 100
      payload = { account_id: companyId, mode: 'payment', variant: { account_id: companyId, currency: 'usd', initial_price: total, billing_type: 'one_time', title: `Task: ${String(post.title).slice(0, 24)}`, force_create_new_plan: true }, metadata: { kind: 'task_post', post_id: post.id, user_id: userId }, redirect_url: `${origin}/dashboard?posted=${post.id}` }
    } else if (parsed.data.kind === 'payment_method') {
      // Setup-mode checkout saves the client's card without charging it.
      payload = { account_id: companyId, mode: 'setup', currency: 'usd', metadata: { kind: 'payment_method', user_id: userId }, redirect_url: `${origin}/dashboard?payment_method=1` }
    } else {
      const { data: activeRole, error: roleError } = await safety.rpc('active_role', { _user_id: userId });
      if (roleError || activeRole !== 'client') return json({ error: 'Client Pro subscriptions are for client accounts only.' }, 403);
      const { data: profile, error: profileError } = await userClient.from('profiles').select('plan,whop_membership_id').eq('user_id', userId).single();
      if (profileError) return json({ error: 'Your subscription status could not be checked.' }, 503);
      if (profile.plan === 'pro' || profile.whop_membership_id) return json({ error: 'Manage your existing subscription in Settings instead of starting another.' }, 409);
      if (!PRO_PLAN_ID || !/^plan_[A-Za-z0-9]+$/.test(PRO_PLAN_ID)) return json({ error: 'The live Client Pro plan ID has not been verified.' }, 503);
      // A payment confirmed in Whop but not yet here must not lead to a second subscription.
      if (await findProMembership(path => whopRequest(key, path), companyId, userId)) return json({ error: 'You already have a Client Pro subscription. It can take a few minutes to appear here.' }, 409);
      const [plan, codes] = await Promise.all([
        whopRequest(key, `/plans/${PRO_PLAN_ID}`),
        whopRequest(key, `/promo_codes?account_id=${encodeURIComponent(companyId)}&first=100`),
      ]);
      const planError = proPlanError(plan, companyId, PRO_PLAN_ID);
      if (planError) return json({ error: planError }, 503);
      if (!Array.isArray(codes.data) || codes.page_info?.has_next_page) return json({ error: 'The existing promotion must be verified before checkout.' }, 503);
      const listed = activeFfo49(codes.data);
      const coupon = listed ? await whopRequest(key, `/promo_codes/${encodeURIComponent(String(listed.id))}`) : null;
      const promotionError = ffo49ProviderError(coupon, companyId, plan.product.id);
      if (promotionError) return json({ error: promotionError }, 503);
      payload = { account_id: companyId, variant_id: PRO_PLAN_ID, metadata: { kind: 'pro', user_id: userId }, redirect_url: `${origin}/settings?pro=1` }
      // Repeated or simultaneous clicks reopen the same checkout instead of creating several.
      idempotencyKey = `pro:${userId}:${PRO_PLAN_ID}:${new URL(origin).host}:${new Date().toISOString().slice(0, 10)}`
    }
    const total = (payload.variant as { initial_price?: number } | undefined)?.initial_price
    if (typeof total === 'number') { const overLimit = await moneyStartError(safety, userId, total); if (overLimit) return json({ error: overLimit }, 503) }
    const res = await fetch(`${WHOP_API_BASE}/checkout_configurations`, { method: 'POST', headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json', ...(apiVersion ? { 'Api-Version-Date': apiVersion } : {}), ...(idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : {}) }, body: JSON.stringify(payload) })
    const text = await res.text()
    if (!res.ok) { console.error(`Whop checkout [${res.status}]`); return json({ error: 'Could not start checkout.' }, 502) }
    const data = JSON.parse(text)
    if (!data.purchase_url) return json({ error: 'Could not start checkout.' }, 502)
    if (extraChargeId) {
      if (typeof data.id !== 'string' || !/^https:\/\//.test(data.purchase_url)) return json({ error: 'Invalid checkout response.' }, 502)
      const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
      const { error } = await admin.from('task_extra_charge_payments').update({ checkout_id: data.id, checkout_url: data.purchase_url }).eq('charge_id', extraChargeId).is('paid_at', null)
      if (error) return json({ error: 'Could not save checkout. Try again to resume it safely.' }, 500)
    }
    return json({ url: parsed.data.kind === 'pro' ? withFfo49(data.purchase_url) : data.purchase_url })
  } catch (e) {
    console.error(e)
    return json({ error: 'Could not start checkout.' }, 500)
  }
})
