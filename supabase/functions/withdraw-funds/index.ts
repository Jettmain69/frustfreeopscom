import { readAllPages, readPayoutDestination } from '../_shared/whop-country-eligibility.ts'
import { moneyStartError } from '../_shared/whop-live.ts'
import { sessionAccessError } from '../_shared/session-access.ts'
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors'
import { createClient } from 'npm:@supabase/supabase-js@2'
import { z } from 'npm:zod@3'
import { WHOP_MODE } from '../_shared/whop-env.ts'
import { whop, whopKey } from '../_shared/whop-payouts.ts'
import { MIN_WITHDRAWAL, payoutAmountError, payoutStore, sendWithdrawal, whopProvider, type Withdrawal } from '../_shared/payout-flow.ts'
import { accountOwnershipError, workerAccountError } from '../_shared/whop-clearance.ts'
import { workerFundingAvailability, workerFundingError } from '../_shared/worker-funding.ts'

const Body = z.object({ action: z.enum(['withdraw', 'availability']).default('withdraw'), amount: z.number().min(MIN_WITHDRAWAL).max(1_000_000).multipleOf(0.01).optional(), app_origin: z.string().url().optional() }).refine(b => b.action === 'availability' || b.amount !== undefined)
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
  const sessionError = await sessionAccessError(userClient)
  if (sessionError) return json({ error: sessionError }, 401)
  const parsed = Body.safeParse(await req.json().catch(() => null))
  if (!parsed.success) return json({ error: `The minimum withdrawal is $${MIN_WITHDRAWAL.toFixed(2)}, in whole cents.` }, 400)
  const { amount, app_origin } = parsed.data
  const userId = claims.claims.sub as string
  const safety = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '');
  if (parsed.data.action === 'withdraw') { const locked = await moneyStartError(safety, userId, amount!); if (locked) return json({ error: locked }, 503); }
  const key = whopKey(), companyId = Deno.env.get('WHOP_COMPANY_ID')
  if (!key || !companyId) return json({ error: 'Withdrawals are not configured yet.' }, 503)
  const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '')

  const { data: profile, error: profileError } = await admin.from('profiles').select('wallet_balance,whop_account_id, whop_account_environment,whop_live_account_confirmed').eq('user_id', userId).maybeSingle()
  if (profileError) return json({ error: 'Your payout details could not be read. Please try again.' }, 500)
  const accountId = profile?.whop_account_environment === WHOP_MODE && profile.whop_live_account_confirmed ? profile.whop_account_id : null
  if (!accountId) return json({ error: 'Complete payout verification before withdrawing.' }, 400)

  try {
    const account = await whop(`/accounts/${encodeURIComponent(accountId)}`, key);
    const accountError = accountOwnershipError(account, accountId, companyId, userId) ?? workerAccountError(account);
    if (accountError) return json({ error: accountError }, 409);
    const billingKey = Deno.env.get('WHOP_API_KEY');
    if (!billingKey) return json({ error: 'Live funding checks are not configured.' }, 503);
    // Availability is an authenticated, read-only check: no account links, reservations or transfers.
    const funding = await workerFundingAvailability(admin, userId, companyId, parsed.data.action === 'availability' ? Number(profile.wallet_balance) : amount!, id => whop(`/payments/${encodeURIComponent(id)}`, billingKey), () => whop(`/accounts/${encodeURIComponent(companyId)}`, key));
    if (parsed.data.action === 'availability') return json(funding);
    if (funding.message) return json({ error: funding.message, available_at: funding.available_at }, 409);
    // 1. A bank account / payout method must be linked on Whop first.
    const method = await readPayoutDestination(path => whop(path, key), accountId)
    if (!method) {
      const origin = app_origin && (ALLOWED.includes(app_origin) || /^https:\/\/[a-z0-9-]+\.lovable\.app$/.test(app_origin)) ? app_origin : ALLOWED[0]
      const link = await whop('/account_links', key, { method: 'POST', body: JSON.stringify({ account_id: accountId, refresh_url: `${origin}/wallet`, return_url: `${origin}/wallet`, use_case: 'payouts_portal' }) })
      if (typeof link.url !== 'string' || !link.url.startsWith('https://')) throw new Error('Whop did not return a payout setup link.')
      return json({ needs_payout_method: true, url: link.url })
    }
    // The saved bank has its own minimum on Whop. It is read before the wallet is touched; an unreadable answer counts as unconfirmed.
    const priced = await readAllPages(path => whop(path, key), `/payouts/methods?account_id=${encodeURIComponent(accountId)}&include_recipients=false&amount=${amount}&currency=usd`).catch(() => [])
    const amountError = payoutAmountError(priced.find(m => m.id === method.id), amount)
    if (amountError) return json({ error: amountError }, 409)
    // 2. Reserve the amount (checks the minimum, verification and balance).
    const { data: request, error: reserveError } = await userClient.rpc('request_withdrawal', { _amount: amount })
    if (reserveError || !request) return json({ error: reserveError?.message ?? 'Could not start withdrawal' }, 400)
    // Recheck after reservation. A restriction discovered now keeps the reservation for finance review.
    const recheck = await workerFundingError(admin, userId, companyId, amount, id => whop(`/payments/${encodeURIComponent(id)}`, billingKey), () => whop(`/accounts/${encodeURIComponent(companyId)}`, key));
    if (recheck) { const { error } = await admin.rpc('payout_flag_internal', { _id: request.id, _reason: recheck, _provider_status: 'eligibility:restricted' }); return json({ error: error ? 'Withdrawal needs financial review.' : recheck }, 409); }
    // 3–4. Transfer to the worker's Whop account, then the bank payout. The reservation is released only when Whop
    // confirms nothing moved; an unknown outcome keeps it reserved and goes to finance review (see payout-flow.ts).
    const result = await sendWithdrawal(request as Withdrawal, accountId, method.id, whopProvider((path, init) => whop(path, key, init), companyId), payoutStore((fn, args) => admin.rpc(fn, args)), m => console.error(m))
    return json(result.body, result.http)
  } catch (e) {
    return json({ error: e instanceof Error ? e.message : 'Withdrawal failed' }, 502)
  }
})
