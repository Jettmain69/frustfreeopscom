import { sessionAccessError } from '../_shared/session-access.ts'
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors'
import { createClient } from 'npm:@supabase/supabase-js@2'
import { z } from 'npm:zod@3'
import { whop } from '../_shared/whop-payouts.ts'

// Shows the signed-in client the masked details of their own saved card, read from Whop.
// Card numbers never reach FrustFreeOps: only the brand, last four digits and expiry Whop returns are passed on, and nothing is stored.
const Body = z.object({ action: z.enum(['get', 'remove']) })
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })
const num = (v: unknown) => { const n = Number(v); return Number.isInteger(n) && n > 0 ? n : null }

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405)
  const auth = req.headers.get('Authorization')
  if (!auth?.startsWith('Bearer ')) return json({ error: 'Unauthorized' }, 401)
  const url = Deno.env.get('SUPABASE_URL') ?? ''
  const userClient = createClient(url, Deno.env.get('SUPABASE_ANON_KEY') ?? '', { global: { headers: { Authorization: auth } } })
  const { data: claims, error: authError } = await userClient.auth.getClaims(auth.slice(7))
  if (authError || !claims?.claims?.sub || claims.claims.role !== 'authenticated') return json({ error: 'Unauthorized' }, 401)
  const sessionError = await sessionAccessError(userClient)
  if (sessionError) return json({ error: sessionError }, 401)
  const parsed = Body.safeParse(await req.json().catch(() => null))
  if (!parsed.success) return json({ error: parsed.error.flatten().fieldErrors }, 400)
  const userId = claims.claims.sub as string
  const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '')
  const [{ data: profile }, { data: method }] = await Promise.all([
    admin.from('profiles').select('payment_method_on_file').eq('user_id', userId).maybeSingle(),
    admin.from('client_payment_methods').select('whop_payment_method_id,financial_environment').eq('user_id', userId).maybeSingle(),
  ])
  const onFile = Boolean(profile?.payment_method_on_file)
  const id = method?.financial_environment === 'live' ? method.whop_payment_method_id as string : undefined
  const key = Deno.env.get('WHOP_API_KEY')
  if (parsed.data.action === 'remove') {
    const { error: needed } = await userClient.rpc('check_payment_method_removal')
    if (needed) return json({ error: needed.message }, 409)
    if (id) {
      if (!key) return json({ error: 'Whop payment-method management is not configured.' }, 503)
      try { await whop(`/payment_methods/${encodeURIComponent(id)}`, key, { method: 'DELETE' }) }
      catch { return json({ error: 'Whop could not remove this card. Your saved payment method was not changed.' }, 502) }
    }
    const { error: failed } = await userClient.rpc('account_settings', { action: 'remove_payment_method' })
    if (failed) return json({ error: 'The provider removed the card, but FrustFreeOps could not update the saved reference. Contact Customer Support before posting hourly work.' }, 500)
    return json({ removed: true })
  }
  if (!onFile || !id || !key) return json({ on_file: onFile, card: null })
  try {
    const found = await whop(`/payment_methods/${encodeURIComponent(id)}`, key) as Record<string, unknown>
    const card = (found.card ?? found) as Record<string, unknown>
    const last4 = String(card.last4 ?? card.last_four ?? '')
    // Without the last four digits there is nothing safe to show, so the screen says details are unavailable.
    if (!/^\d{4}$/.test(last4)) return json({ on_file: true, card: null })
    return json({ on_file: true, card: { brand: typeof card.brand === 'string' ? card.brand.slice(0, 30) : null, last4, exp_month: num(card.exp_month), exp_year: num(card.exp_year) } })
  } catch {
    return json({ on_file: true, card: null })
  }
})
