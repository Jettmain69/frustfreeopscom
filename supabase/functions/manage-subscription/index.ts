import { WHOP_MODE } from '../_shared/whop-env.ts'
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors'
import { createClient } from 'npm:@supabase/supabase-js@2'
import { z } from 'npm:zod@3'
import { whop, whopKey } from '../_shared/whop-payouts.ts'

// Shows the signed-in account's own Pro subscription and lets them cancel it at the end of the paid period.
// The plan itself only changes when Whop's signed webhook reports the membership ended.
const Body = z.object({ action: z.enum(['status', 'cancel', 'remove_method', 'method']) })
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })
const LIVE = ['active', 'trialing', 'past_due', 'canceling']
type Membership = { manage_url?:string; id?: string; status?: string; cancel_at_period_end?: boolean; current_period_end?: string | null; expires_at?: string | null; metadata?: Record<string, unknown> | null }
const view = (m: Membership) => ({ manage_url: m.manage_url && /^https:\/\/([a-z0-9-]+\.)*whop\.com\//i.test(m.manage_url) ? m.manage_url : null, plan: 'pro', billed: true, status: m.status ?? 'active', cancel_at_period_end: Boolean(m.cancel_at_period_end) || m.status === 'canceling', period_end: m.current_period_end ?? m.expires_at ?? null })

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405)
  const auth = req.headers.get('Authorization')
  if (!auth?.startsWith('Bearer ')) return json({ error: 'Unauthorized' }, 401)
  const url = Deno.env.get('SUPABASE_URL') ?? ''
  const userClient = createClient(url, Deno.env.get('SUPABASE_ANON_KEY') ?? '', { global: { headers: { Authorization: auth } } })
  const { data: claims, error: authError } = await userClient.auth.getClaims(auth.slice(7))
  if (authError || (await userClient.rpc('member_access')).data !== true || !claims?.claims?.sub) return json({ error: 'Unauthorized' }, 401)
  const parsed = Body.safeParse(await req.json().catch(() => null))
  if (!parsed.success) return json({ error: parsed.error.flatten().fieldErrors }, 400)
  const userId = claims.claims.sub as string
  const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '')
  const { data: profile, error } = await admin.from('profiles').select('plan, whop_membership_id').eq('user_id', userId).maybeSingle()
  if (error || !profile) return json({ error: 'Account not found' }, 404)
  const { data: active } = await admin.rpc('active_role', { _user_id: userId })
  if (active !== 'client') return json({error:'Switch to Client first'},403)
  if (parsed.data.action === 'method' || parsed.data.action === 'remove_method') {
    const { data: method, error: readError } = await admin.from('client_payment_methods')
      .select('whop_member_id,whop_payment_method_id,environment').eq('user_id',userId).maybeSingle()
    if (readError) return json({error:'Could not load payment setup'},500)
    if (!method || method.environment !== WHOP_MODE) return json({linked:false})
    if (parsed.data.action === 'method') return json({linked:true})
    const outstanding = await admin.from('tasks').select('id').eq('client_id',userId).eq('pricing_type','hourly')
      .or('status.in.(open,agreement_pending,locked,submitted,disputed,payment_due),hourly_charge_status.in.(pending,processing,failed)').limit(1)
    if (outstanding.error || outstanding.data?.length) return json({error:'Settle active hourly work first'},409)
    const key=whopKey()
    if (!key) return json({error:'Whop is unavailable'},503)
    const id=method.whop_payment_method_id
    try {
      const deleted=await whop(`/payment_methods/${encodeURIComponent(id)}?member_id=${encodeURIComponent(method.whop_member_id)}`,key,
        {method:'DELETE',headers:{'Idempotency-Key':'remove-'+id}})
      if (deleted !== true) return json({error:'Whop did not confirm removal'},409)
      const cleared=await admin.rpc('removed_client_method',{member:userId,method:id,mode:WHOP_MODE})
      if(cleared.error||!cleared.data)return json({error:'Payment setup changed. Refresh or contact support.'},409)
      return json({removed:true})
    } catch {return json({error:'Whop could not remove this method. Check active subscriptions or contact support.'},409)}
  }
  if (profile.plan !== 'pro') return json({ plan: 'free', billed: false })
  const key = Deno.env.get('WHOP_API_KEY') || whopKey(), companyId = Deno.env.get('WHOP_COMPANY_ID')
  if (!key || !companyId) return json({ plan: 'pro', billed: false })
  try {
    let id = profile.whop_membership_id as string | null
    if (!id) {
      // Subscriptions started before the reference was stored: find the one tagged with this account.
      const list = await whop(`/memberships?account_id=${encodeURIComponent(companyId)}&first=100`, key)
      const found = ((list.data ?? []) as Membership[]).find(m => m.metadata?.kind === 'pro' && m.metadata?.user_id === userId && LIVE.includes(String(m.status)))
      if (found?.id) { id = found.id; await admin.from('profiles').update({ whop_membership_id: id }).eq('user_id', userId) }
    }
    // Pro without a Whop membership is complimentary access: nothing is billed, so there is nothing to cancel.
    if (!id) return json({ plan: 'pro', billed: false })
    if (parsed.data.action === 'cancel') {
      const cancelled = await whop(`/memberships/${encodeURIComponent(id)}/cancel`, key, { method: 'POST', body: JSON.stringify({ cancel_at_period_end: true }) }) as Membership
      return json({ ...view(cancelled), cancel_at_period_end: true })
    }
    return json(view(await whop(`/memberships/${encodeURIComponent(id)}`, key) as Membership))
  } catch (e) {
    return json({ error: e instanceof Error ? e.message : 'Subscription service is unavailable.' }, 502)
  }
})
