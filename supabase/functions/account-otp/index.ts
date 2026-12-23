import { sessionAccessError } from '../_shared/session-access.ts'
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors'
import { createClient } from 'npm:@supabase/supabase-js@2'
import { z } from 'npm:zod@3'
import { EmailAPIError } from 'npm:@lovable.dev/email-js@0.17.0'
import { sendTemplateEmail } from '../_shared/transactional-email-templates/send-email.ts'

// Emails a one-time code to the signed-in member's own registered address.
// Only a hash of the code is stored; the code is checked by account_settings('verify_code'), never here.
const Body = z.object({ purpose: z.literal('delete_account') })
const CODE_MINUTES = 10
const RESEND_SECONDS = 60
const ACTION: Record<string, string> = { delete_account: 'confirm your account deletion request' }
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })
const sha256 = async (text: string) => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)))).map(b => b.toString(16).padStart(2, '0')).join('')

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  try {
    if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405)
    const auth = req.headers.get('Authorization')
    if (!auth?.startsWith('Bearer ')) return json({ error: 'Unauthorized' }, 401)
    const url = Deno.env.get('SUPABASE_URL')!
    const userClient = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, { global: { headers: { Authorization: auth } } })
    const { data: claims, error: authError } = await userClient.auth.getClaims(auth.slice(7))
    if (authError || !claims?.claims?.sub || claims.claims.role !== 'authenticated') return json({ error: 'Unauthorized' }, 401)
    const sessionError = await sessionAccessError(userClient)
    if (sessionError) return json({ error: sessionError }, 401)
    const parsed = Body.safeParse(await req.json().catch(() => null))
    if (!parsed.success) return json({ error: parsed.error.flatten().fieldErrors }, 400)
    const userId = claims.claims.sub as string
    const { purpose } = parsed.data
    const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)

    const { data: profile } = await admin.from('profiles').select('access_revoked').eq('user_id', userId).maybeSingle()
    if (!profile || profile.access_revoked) return json({ error: 'This account cannot request a code.' }, 403)
    // One code a minute for this account and purpose, so the member's inbox cannot be flooded.
    const { data: last } = await admin.from('account_otps').select('created_at').eq('user_id', userId).eq('purpose', purpose).order('created_at', { ascending: false }).limit(1).maybeSingle()
    const waited = last ? (Date.now() - Date.parse(last.created_at as string)) / 1000 : RESEND_SECONDS
    if (waited < RESEND_SECONDS) return json({ error: `Please wait ${Math.ceil(RESEND_SECONDS - waited)} seconds before asking for another code.` }, 429)

    const { data: account } = await admin.auth.admin.getUserById(userId)
    const email = account?.user?.email
    if (!email) return json({ error: 'This account has no email address to send a code to.' }, 400)

    const code = String(crypto.getRandomValues(new Uint32Array(1))[0] % 1_000_000).padStart(6, '0')
    const { data: row, error: saveError } = await admin.from('account_otps')
      .insert({ user_id: userId, purpose, code_hash: await sha256(code + userId), expires_at: new Date(Date.now() + CODE_MINUTES * 60_000).toISOString() })
      .select('id').single()
    if (saveError || !row) return json({ error: 'The code could not be prepared. Please try again.' }, 500)
    try {
      const result = await sendTemplateEmail('verification-code', email, { templateData: { code, minutes: String(CODE_MINUTES), action: ACTION[purpose] }, idempotencyKey: `account-otp-${row.id}` })
      if (!result.sent) {
        await admin.from('account_otps').delete().eq('id', row.id)
        return json({ error: 'We could not email the code to your address. Please contact Customer Support.' }, 502)
      }
    } catch (e) {
      await admin.from('account_otps').delete().eq('id', row.id)
      if (e instanceof EmailAPIError) { console.error('code email not sent', e.code, e.status); return json({ error: 'The code could not be emailed right now. Please try again in a few minutes.' }, 502) }
      throw e
    }
    return json({ sent: true, expires_in: CODE_MINUTES * 60 })
  } catch (e) {
    console.error('account-otp failed', e instanceof Error ? e.name : 'unknown error')
    return json({ error: 'The code could not be sent.' }, 500)
  }
})
