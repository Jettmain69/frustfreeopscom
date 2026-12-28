import { liveMoneyError } from '../_shared/whop-live.ts'
import { sessionAccessError } from '../_shared/session-access.ts'
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors'
import { createClient } from 'npm:@supabase/supabase-js@2'
import { z } from 'npm:zod@3'
import { whop } from '../_shared/whop-payouts.ts'
import { membershipOwnershipError } from '../_shared/whop-clearance.ts'
import { isProTestAccount, readProTest } from '../_shared/pro-test.ts'

// Shows the signed-in account's own Pro subscription and lets them cancel it at the end of the paid period.
// The plan itself only changes when Whop's signed webhook reports the membership ended.
const Body = z.object({ action: z.enum(['status', 'cancel']) })
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })
const LIVE = ['active', 'trialing', 'past_due', 'canceling']
type Membership = { id?: string; status?: string; cancel_at_period_end?: boolean; current_period_end?: string | null; expires_at?: string | null; metadata?: Record<string, unknown> | null; account?: { id?: string }; variant_id?: string }
const view = (m: Membership) => ({ plan: 'pro', billed: true, status: m.status ?? 'active', cancel_at_period_end: Boolean(m.cancel_at_period_end) || m.status === 'canceling', period_end: m.current_period_end ?? m.expires_at ?? null })

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405)
  const auth = req.headers.get('Authorization')
  if (!auth?.startsWith('Bearer ')) return json({ error: 'Unauthorized' }, 401)
  const url = Deno.env.get('SUPABASE_URL') ?? ''
  const userClient = createClient(url, Deno.env.get('SUPABASE_ANON_KEY') ?? '', { global: { headers: { Authorization: auth } } })
  const { data: claims, error: authError } = await userClient.auth.getClaims(auth.slice(7))
  if (authError || !claims?.claims?.sub) return json({ error: 'Unauthorized' }, 401)
  const sessionError = await sessionAccessError(userClient)
  if (sessionError) return json({ error: sessionError }, 401)
  const parsed = Body.safeParse(await req.json().catch(() => null))
  if (!parsed.success) return json({ error: parsed.error.flatten().fieldErrors }, 400)
  const userId = claims.claims.sub as string
  const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '')
  if (parsed.data.action === 'cancel' && !isProTestAccount(readProTest(Deno.env.get('WHOP_PRO_TEST')), userId)) { const locked = await liveMoneyError(admin); if (locked) return json({ error: locked }, 503); }
  const { data: profile, error } = await admin.from('profiles').select('plan, whop_membership_id').eq('user_id', userId).maybeSingle()
  if (error || !profile) return json({ error: 'Account not found' }, 404)
  if (profile.plan !== 'pro') return json({ plan: 'free', billed: false })
  const key = Deno.env.get('WHOP_API_KEY'), companyId = Deno.env.get('WHOP_COMPANY_ID')
  if (!key || !companyId) return json({ plan: 'pro', billed: false })
  try {
    let id = profile.whop_membership_id as string | null
    if (!id) {
      // Subscriptions started before the reference was stored: find the one tagged with this account.
      let cursor: string | undefined;
      do {
        const query = new URLSearchParams({ account_id: companyId, first: '100' }); if (cursor) query.set('after', cursor);
        const list = await whop(`/memberships?${query}`, key);
        const found = ((list.data ?? []) as Membership[]).find(m => m.metadata?.kind === 'pro' && m.metadata?.user_id === userId && LIVE.includes(String(m.status)));
        if (found?.id) { id = found.id; break; }
        const next = list.page_info?.has_next_page ? list.page_info.end_cursor : undefined;
        if (next && (typeof next !== 'string' || next === cursor)) throw new Error('Subscription lookup could not finish safely.');
        cursor = next;
      } while (cursor);
    }
    // Pro without a Whop membership is complimentary access: nothing is billed, so there is nothing to cancel.
    if (!id) return json({ plan: 'pro', billed: false })
    const planId = Deno.env.get('WHOP_PRO_PLAN_ID');
    if (!planId) return json({ error: 'Live subscription verification is not configured.' }, 503);
    const current = await whop(`/memberships/${encodeURIComponent(id)}`, key) as Membership;
    if (membershipOwnershipError(current, companyId, planId, userId)) return json({ error: 'Subscription ownership could not be verified.' }, 409);
    if (parsed.data.action === 'cancel') {
      if (current.cancel_at_period_end || current.status === 'canceled') return json(view(current));
      const cancelled = await whop(`/memberships/${encodeURIComponent(id)}/cancel`, key, { method: 'POST', headers: { 'Idempotency-Key': `cancel-${id}` }, body: JSON.stringify({ cancel_at_period_end: true }) }) as Membership
      return json({ ...view(cancelled), cancel_at_period_end: true })
    }
    return json(view(current))
  } catch (e) {
    return json({ error: e instanceof Error ? e.message : 'Subscription service is unavailable.' }, 502)
  }
})
