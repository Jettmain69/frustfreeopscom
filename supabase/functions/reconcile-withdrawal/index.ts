import { liveMoneyError, liveRecordError } from '../_shared/whop-live.ts'
import { sessionAccessError } from '../_shared/session-access.ts'
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors'
import { createClient } from 'npm:@supabase/supabase-js@2'
import { z } from 'npm:zod@3'
import { WHOP_MODE } from '../_shared/whop-env.ts'
import { whop, whopKey } from '../_shared/whop-payouts.ts'
import { payoutStore, reconcileWithdrawal, whopProvider, type Withdrawal } from '../_shared/payout-flow.ts'
import { accountOwnershipError } from '../_shared/whop-clearance.ts'

// Finance "Check with Whop": reads what Whop holds for one withdrawal and settles it only where Whop's answer is definite.
// It never creates the outbound transfer or a bank payout; the only money it can move is the recovery of a failed payout.
const Body = z.object({ id: z.string().uuid() })
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })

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
  // Checked as the caller, so only Finance staff and super-admins get any further.
  const { data: allowed, error: roleError } = await userClient.rpc('is_finance_admin')
  if (roleError) return json({ error: 'Your access could not be checked.' }, 500)
  if (allowed !== true) return json({ error: 'Financial administrators only' }, 403)
  const parsed = Body.safeParse(await req.json().catch(() => null))
  if (!parsed.success) return json({ error: parsed.error.flatten().fieldErrors }, 400)
  const safety = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '');
  const locked = await liveMoneyError(safety); if (locked) return json({ error: locked }, 503);
  const historical = await liveRecordError(safety, 'payout_requests', parsed.data.id); if (historical) return json({ error: historical }, 409);
  const key = whopKey(), companyId = Deno.env.get('WHOP_COMPANY_ID')
  if (!key || !companyId) return json({ error: 'Whop is not configured.' }, 503)
  const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '')
  const { data: request, error } = await admin.from('payout_requests').select('id,status,amount,worker_id,requested_at,whop_transfer_id,whop_payout_id,recovery_transfer_id,wallet_restored_at').eq('id', parsed.data.id).maybeSingle()
  if (error) return json({ error: 'The withdrawal could not be read.' }, 500)
  if (!request) return json({ error: 'Withdrawal not found' }, 404)
  const { data: profile, error: profileError } = await admin.from('profiles').select('whop_account_id,whop_account_environment,whop_live_account_confirmed').eq('user_id', request.worker_id).maybeSingle()
  if (profileError) return json({ error: "The professional's payout account could not be read." }, 500)
  const accountId = profile?.whop_account_environment === WHOP_MODE && profile.whop_live_account_confirmed ? profile.whop_account_id : null
  try {
    if (!accountId) return json({ error: 'Live professional account ownership requires verification.' }, 409);
    const ownership = accountOwnershipError(await whop(`/accounts/${encodeURIComponent(accountId)}`, key), accountId, companyId, request.worker_id);
    if (ownership) return json({ error: ownership }, 409);
    const finding = await reconcileWithdrawal(request as Withdrawal, accountId, whopProvider((path, init) => whop(path, key, init), companyId), payoutStore((fn, args) => admin.rpc(fn, args)))
    return json({ finding })
  } catch (e) {
    console.error('reconcile', request.id, e instanceof Error ? e.message : 'failed')
    return json({ error: `Whop could not be checked: ${e instanceof Error ? e.message.slice(0, 200) : 'unknown error'}. Nothing was changed.` }, 502)
  }
})
