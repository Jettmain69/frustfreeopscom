import { sessionAccessError } from '../_shared/session-access.ts'
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors'
import { createClient } from 'npm:@supabase/supabase-js@2'
import { z } from 'npm:zod@3'
import { WHOP_API_BASE, WHOP_MODE } from '../_shared/whop-env.ts'
import { accountOwnershipError, type WhopAccount } from '../_shared/whop-clearance.ts'

const WHOP = WHOP_API_BASE
const Body = z.object({ user_id: z.string().uuid(), email: z.string().email().max(255), action: z.enum(['start', 'status']).default('start'), app_origin: z.string().url().optional() })
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })
const STATUSES = ['not_started', 'pending', 'manual_review', 'approved', 'rejected']

async function whop(path: string, key: string, init: RequestInit = {}) {
  const res = await fetch(`${WHOP}${path}`, { ...init, headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json', 'Api-Version-Date': '2026-11-25', ...init.headers } })
  const text = await res.text()
  if (!res.ok) { console.error(`Whop request failed [${res.status}]`); throw new Error(`Whop request failed (${res.status})`) }
  return JSON.parse(text)
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  try {
    const auth = req.headers.get('Authorization')
    if (!auth?.startsWith('Bearer ')) return json({ error: 'Unauthorized' }, 401)
    const url = Deno.env.get('SUPABASE_URL') ?? ''
    const userClient = createClient(url, Deno.env.get('SUPABASE_ANON_KEY') ?? '', { global: { headers: { Authorization: auth } } })
    const { data: claims, error: authError } = await userClient.auth.getClaims(auth.slice(7))
    if (authError || !claims?.claims) return json({ error: 'Unauthorized' }, 401)
    const sessionError = await sessionAccessError(userClient)
    if (sessionError) return json({ error: sessionError }, 401)
    const parsed = Body.safeParse(await req.json())
    if (!parsed.success) return json({ error: parsed.error.flatten().fieldErrors }, 400)
    const { user_id, email, action, app_origin } = parsed.data
    if (claims.claims.sub !== user_id || String(claims.claims.email ?? '').toLowerCase() !== email.toLowerCase()) return json({ error: 'You can only set up your own payouts.' }, 403)
    const key = Deno.env.get('WHOP_LIVE_ACCOUNT_API_KEY')
    if (!key) return json({ error: 'Payout setup is not configured.' }, 500)
    const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '')
    const { data: role } = await admin.from('user_roles').select('role').eq('user_id', user_id).eq('role', 'worker').maybeSingle()
    if (role?.role !== 'worker') return json({ error: 'Payout onboarding is for workers only.' }, 403)
    const { data: profile, error } = await admin.from('profiles').select('whop_account_id, whop_account_environment,whop_live_account_confirmed').eq('user_id', user_id).single()
    if (error) throw error
    const companyId = Deno.env.get('WHOP_COMPANY_ID')
    if (!companyId) return json({ error: 'Payout setup is not configured.' }, 500)
    const mine = (account: WhopAccount) => typeof account.id === 'string' && !accountOwnershipError(account, account.id, companyId, user_id)
    let accountId: string | null = profile.whop_account_environment === WHOP_MODE && profile.whop_live_account_confirmed ? profile.whop_account_id : null
    const save = async (id: string) => {
      const saved = await admin.from('profiles').update({ whop_account_id: id, whop_account_environment: WHOP_MODE, whop_live_account_confirmed: false, whop_verification_status: 'not_started', identity_verification_status: 'unverified' }).eq('user_id', user_id)
      if (saved.error) throw saved.error
      return id
    }
    if (!accountId) {
      // An earlier attempt may have created the account without finishing: use that one, never a second account.
      const list = await whop(`/accounts?external_id=${encodeURIComponent(user_id)}&first=10`, key)
      const found = ((list.data ?? []) as WhopAccount[]).filter(mine)
      if (found.length > 1) return json({ error: 'More than one payout account was found for you. Contact support so we can settle it.' }, 409)
      if (found[0]?.id) accountId = await save(found[0].id)
    }
    if (!accountId && action === 'status') return json({ status: 'not_started', verified: false })
    if (!accountId) {
      const account = await whop('/accounts', key, { method: 'POST', headers: { 'Idempotency-Key': `${WHOP_MODE}-${role.role}-${user_id}` }, body: JSON.stringify({ email, external_id: user_id }) })
      if (typeof account.id !== "string" || !/^biz_[A-Za-z0-9]+$/.test(account.id)) throw new Error("Whop did not return a payout account.")
      accountId = await save(account.id)
    }
    if (!accountId) return json({ error: "Payout account is unavailable." }, 502)
    const account = await whop(`/accounts/${encodeURIComponent(accountId)}`, key)
    if (accountOwnershipError(account, accountId, companyId, user_id)) return json({ error: 'Whop payout account ownership could not be verified.' }, 409)
    const individual = account.verification?.individual
    const raw = typeof individual === 'string' ? individual : individual?.status ?? 'not_started'
    const status = STATUSES.includes(raw) ? raw : 'pending'
    const { data: synced, error: syncError } = await admin.from('profiles').update({ whop_live_account_confirmed: true, whop_verification_status: status, whop_verified_at: status === 'approved' ? new Date().toISOString() : null, identity_verification_status: status === 'approved' ? 'verified' : 'unverified' }).eq('user_id', user_id).eq('whop_account_id', accountId).select('user_id')
    if (syncError) throw syncError
    if (!synced?.length) return json({ error: 'Your payout account changed while we were checking it. Please try again.' }, 409)
    const { error: holdError } = await admin.rpc('set_whop_financial_hold', { _reference: `account:${accountId}`, _worker_id: user_id, _task_id: null, _active: account.status !== 'active' || account.payouts_enabled !== true, _reason: 'Authoritative Whop account payout restrictions' });
    if (holdError) throw holdError;
    if (action === 'status' || status === 'approved') return json({ status, verified: status === 'approved' })
    const allowed = ['https://frustfreeops.com', 'https://www.frustfreeops.com', 'https://frustfreeopscom.lovable.app']
    const origin = app_origin && (allowed.includes(app_origin) || /^https:\/\/[a-z0-9-]+\.lovable\.app$/.test(app_origin) || false) ? app_origin : allowed[0]
    const link = await whop('/account_links', key, { method: 'POST', body: JSON.stringify({ account_id: accountId, refresh_url: `${origin}/payout-setup`, return_url: `${origin}/payout-setup/complete`, use_case: 'account_onboarding' }) })
    if (typeof link.url !== "string" || !link.url.startsWith("https://")) throw new Error("Whop did not return an onboarding link.")
    return json({ url: link.url, status, verified: false })
  } catch (e) {
    console.error(e)
    return json({ error: e instanceof Error ? e.message : 'Payout setup failed' }, 502)
  }
})
