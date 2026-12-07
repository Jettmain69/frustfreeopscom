import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors'
import { createClient } from 'npm:@supabase/supabase-js@2'
import { z } from 'npm:zod@3'
import { WHOP_MODE } from '../_shared/whop-env.ts'
import { whop, whopKey, pickPayoutMethod, type PayoutMethod } from '../_shared/whop-payouts.ts'

const Body = z.object({ amount: z.number().min(10).max(1_000_000).multipleOf(0.01), app_origin: z.string().url().optional() })
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })
const ALLOWED = ['https://frustfreeops.com', 'https://www.frustfreeops.com', 'https://frustfreeopscom.lovable.app']

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405)
  const auth = req.headers.get('Authorization')
  if (!auth?.startsWith('Bearer ')) return json({ error: 'Unauthorized' }, 401)
  const url = Deno.env.get('SUPABASE_URL') ?? ''
  const userClient = createClient(url, Deno.env.get('SUPABASE_ANON_KEY') ?? '', { global: { headers: { Authorization: auth } } })
  const { data: claims, error: authError } = await userClient.auth.getClaims(auth.slice(7))
  if (authError || !claims?.claims?.sub) return json({ error: 'Unauthorized' }, 401)
  const parsed = Body.safeParse(await req.json().catch(() => null))
  if (!parsed.success) return json({ error: 'The minimum withdrawal is $10.00, in whole cents.' }, 400)
  const { amount, app_origin } = parsed.data
  const userId = claims.claims.sub as string
  const key = whopKey(), companyId = Deno.env.get('WHOP_COMPANY_ID')
  if (!key || !companyId) return json({ error: 'Withdrawals are not configured yet.' }, 503)
  const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '')

  const { data: profile } = await admin.from('profiles').select('whop_account_id, whop_account_environment').eq('user_id', userId).maybeSingle()
  const accountId = profile?.whop_account_environment === WHOP_MODE ? profile.whop_account_id : null
  if (!accountId) return json({ error: 'Complete payout verification before withdrawing.' }, 400)

  try {
    // 1. A bank account / payout method must be linked on Whop first.
    const methods = await whop(`/payouts/methods?account_id=${encodeURIComponent(accountId)}&first=50`, key)
    const method = pickPayoutMethod((methods.data ?? []) as PayoutMethod[])
    if (!method) {
      const origin = app_origin && (ALLOWED.includes(app_origin) || /^https:\/\/[a-z0-9-]+\.lovable\.app$/.test(app_origin)) ? app_origin : ALLOWED[0]
      const link = await whop('/account_links', key, { method: 'POST', body: JSON.stringify({ account_id: accountId, refresh_url: `${origin}/wallet`, return_url: `${origin}/wallet`, use_case: 'payouts_portal' }) })
      if (typeof link.url !== 'string' || !link.url.startsWith('https://')) throw new Error('Whop did not return a payout setup link.')
      return json({ needs_payout_method: true, url: link.url })
    }
    // 2. Reserve the amount (checks $10 minimum, verification and balance).
    const { data: request, error: reserveError } = await userClient.rpc('request_withdrawal', { _amount: amount })
    if (reserveError || !request) return json({ error: reserveError?.message ?? 'Could not start withdrawal' }, 400)
    const meta = { payout_request_id: request.id }
    // 3. Move funds from the platform balance to the worker's Whop account.
    let transfer
    try {
      transfer = await whop('/transfers', key, { method: 'POST', headers: { 'Idempotency-Key': `wd-${request.id}` }, body: JSON.stringify({ type: 'balance', amount, currency: 'usd', origin_id: companyId, destination_id: accountId, idempotence_key: `wd-${request.id}`, notes: 'FrustFreeOps withdrawal', metadata: meta }) })
    } catch (e) {
      // Whop's own error message (never the response body) is kept so a failed withdrawal can be explained later.
      const why = (e instanceof Error ? e.message : 'Whop error').slice(0, 200)
      await admin.rpc('payout_finish_internal', { _id: request.id, _completed: false, _reason: `Transfer could not be started (${why}); balance returned to wallet.` })
      return json({ error: `Withdrawal failed and your balance was returned: ${why}` }, 502)
    }
    const transferId = typeof transfer.id === 'string' ? transfer.id : null
    // 4. Send it from the worker's Whop account to their bank.
    try {
      const quote = await whop('/payouts/quotes', key, { method: 'POST', headers: { 'Idempotency-Key': `wdq-${request.id}` }, body: JSON.stringify({ account_id: accountId, amount, currency: 'usd', payout_method_id: method.id }) })
      const payout = await whop('/payouts', key, { method: 'POST', headers: { 'Idempotency-Key': `wdp-${request.id}` }, body: JSON.stringify({ account_id: accountId, amount, currency: 'usd', payout_method_id: method.id, quote_token: quote.quote_token, metadata: meta, notes: 'FrustFreeOps withdrawal' }) })
      await admin.rpc('payout_mark_processing_internal', { _id: request.id, _transfer_id: transferId, _payout_id: typeof payout.id === 'string' ? payout.id : null, _note: null })
      return json({ status: 'processing', payout_id: payout.id ?? null })
    } catch (e) {
      await admin.rpc('payout_mark_processing_internal', { _id: request.id, _transfer_id: transferId, _payout_id: null, _note: `Funds reached your Whop payout balance, but the bank payout could not start: ${e instanceof Error ? e.message : 'Whop error'}` })
      return json({ status: 'processing', warning: 'Funds are in your Whop payout balance; the bank transfer could not start automatically.' })
    }
  } catch (e) {
    return json({ error: e instanceof Error ? e.message : 'Withdrawal failed' }, 502)
  }
})
