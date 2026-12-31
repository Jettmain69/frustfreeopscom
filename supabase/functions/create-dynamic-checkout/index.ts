import { checkoutFailure } from '../_shared/whop-checkout-error.ts'
import { liveRecordError, moneyStartError } from '../_shared/whop-live.ts'
import { sessionAccessError } from '../_shared/session-access.ts'
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors'
import { WHOP_API_BASE } from '../_shared/whop-env.ts'
import { createClient } from 'npm:@supabase/supabase-js@2'
import { z } from 'npm:zod@3'

// One-time Whop checkout at the exact budget both parties confirmed for a scheduled task.
const Body = z.object({ task_id: z.string().uuid(), app_origin: z.string().url().optional() })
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
    const locked = await moneyStartError(safety, userId); if (locked) return json({ error: locked }, 503);
    const historical = await liveRecordError(safety, 'tasks', parsed.data.task_id); if (historical) return json({ error: historical }, 409);
    const key = Deno.env.get('WHOP_API_KEY'); const companyId = Deno.env.get('WHOP_COMPANY_ID')
    if (!key || !companyId) return json({ error: 'Payments are not configured yet.' }, 503)
    const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
    // Scheduled / high-value checkout is behind the platform switch.
    const { data: flag } = await admin.from('platform_config').select('enabled').eq('key', 'high_value_tasks_enabled').maybeSingle()
    if (flag?.enabled !== true) return json({ error: 'High-value scheduled projects are launching soon. Standard tasks are live now.' }, 403)
    const { data: task, error } = await admin.from('tasks').select('id, client_id, status, title, approved_price, platform_fee, protection_fee').eq('id', parsed.data.task_id).maybeSingle()
    if (error) throw error
    if (!task || task.client_id !== userId) return json({ error: 'Task not found' }, 404)
    if (!['payment_due', 'price_finalized'].includes(task.status) || task.approved_price == null) return json({ error: 'This task is not awaiting payment.' }, 409)
    const { count } = await admin.from('task_budget_proposals').select('id', { count: 'exact', head: true }).eq('task_id', task.id).eq('status', 'confirmed')
    if (!count) return json({ error: 'The budget has not been confirmed by both parties.' }, 409)
    const total = Math.round((Number(task.approved_price) + Number(task.platform_fee ?? 0) + Number(task.protection_fee ?? 0)) * 100) / 100
    const overLimit = await moneyStartError(safety, userId, total); if (overLimit) return json({ error: overLimit }, 503);
    const apiVersion = '2026-11-25'
    const payload = {
      account_id: companyId, mode: 'payment', variant: { account_id: companyId, currency: 'usd', initial_price: total, billing_type: 'one_time', title: `Task: ${String(task.title).slice(0, 24)}`, force_create_new_plan: true },
      metadata: { kind: 'task', task_id: task.id, user_id: userId },
      redirect_url: `${allowedOrigin(parsed.data.app_origin)}/dashboard?paid=${task.id}`,
    }
    const res = await fetch(`${WHOP_API_BASE}/checkout_configurations`, { method: 'POST', headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json', ...(apiVersion ? { 'Api-Version-Date': apiVersion } : {}) }, body: JSON.stringify(payload) })
    const text = await res.text()
    if (!res.ok) { const failure = checkoutFailure(res.status, text, 'Could not start checkout.'); console.error(failure.log); return json({ error: failure.message }, 502) }
    const data = JSON.parse(text)
    if (!data.purchase_url) return json({ error: 'Could not start checkout.' }, 502)
    return json({ purchase_url: data.purchase_url, url: data.purchase_url, amount: total })
  } catch (e) {
    console.error(e)
    return json({ error: 'Could not start checkout.' }, 500)
  }
})
