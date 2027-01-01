import { sessionAccessError } from '../_shared/session-access.ts'
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors'
import { createClient } from 'npm:@supabase/supabase-js@2'
import { z } from 'npm:zod@3'
import { WHOP_MODE } from '../_shared/whop-env.ts'
import { whop, WhopError } from '../_shared/whop-payouts.ts'
import { onboardingStore, runPayoutOnboarding } from '../_shared/payout-onboarding.ts'

// The country and region are never accepted here: they are read from the worker's own account.
const Body = z.object({ user_id: z.string().uuid(), email: z.string().email().max(255), action: z.enum(['start', 'status', 'manage']).default('start'), recheck: z.boolean().default(false), app_origin: z.string().url().optional() })
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })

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
    const { user_id, email, action, recheck, app_origin } = parsed.data
    if (claims.claims.sub !== user_id || String(claims.claims.email ?? '').toLowerCase() !== email.toLowerCase()) return json({ error: 'You can only set up your own payouts.' }, 403)
    const key = Deno.env.get('WHOP_LIVE_ACCOUNT_API_KEY')
    if (!key) return json({ error: 'Payout setup is not configured.' }, 500)
    const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '')
    const { data: role } = await admin.from('user_roles').select('role').eq('user_id', user_id).eq('role', 'worker').maybeSingle()
    if (role?.role !== 'worker') return json({ error: 'Payout onboarding is for professionals only.' }, 403)
    const companyId = Deno.env.get('WHOP_COMPANY_ID')
    if (!companyId) return json({ error: 'Payout setup is not configured.' }, 500)
    const allowed = ['https://frustfreeops.com', 'https://www.frustfreeops.com', 'https://frustfreeopscom.lovable.app']
    const origin = app_origin && (allowed.includes(app_origin) || /^https:\/\/[a-z0-9-]+\.lovable\.app$/.test(app_origin) || false) ? app_origin : allowed[0]
    const result = await runPayoutOnboarding({ store: onboardingStore(admin), whop: (path, init) => whop(path, key, init), companyId, mode: WHOP_MODE, userId: user_id, email, action, recheck, origin })
    return json(result.body, result.http)
  } catch (e) {
    if (e instanceof WhopError && [409, 429].includes(e.status)) {
      return json({ error: 'Whop is busy. Your saved details are unchanged. Try again in two minutes.' }, e.status)
    }
    if (e instanceof Error && ['TimeoutError', 'AbortError'].includes(e.name)) {
      return json({ error: 'Whop did not respond in time. Try again in two minutes.' }, 504)
    }
    console.error('Payout setup failed', e instanceof Error ? e.message : 'unknown error')
    return json({ error: 'Payout setup could not be completed just now. Please try again in a few minutes.' }, 502)
  }
})
