import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors'
import { createClient } from 'npm:@supabase/supabase-js@2'
import { z } from 'npm:zod@3'
import { EmailAPIError } from 'npm:@lovable.dev/email-js@0.17.0'
import { sendTemplateEmail } from '../_shared/transactional-email-templates/send-email.ts'
import { emailFor, type Row, type Source } from './message.ts'

// Called only by the database (email_notify triggers) with the private dispatch token.
// It reads the row itself, so the caller chooses neither the recipient nor the text.
const Deliver = z.object({ source: z.enum(['task', 'quote', 'direct', 'support', 'founding', 'account']), id: z.string().uuid() })
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })
const same = (a: string, b: string) => {
  if (a.length !== b.length) return false
  let diff = 0
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i)
  return diff === 0
}
const TABLES: Record<Source, string> = { task: 'worker_notifications', quote: 'quote_notifications', direct: 'direct_messages', support: 'support_ticket_replies', founding: 'founding_members', account: 'account_notifications' }

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  try {
    if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405)
    const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
    const token = req.headers.get('x-push-token') ?? ''
    const { data: cfg } = await admin.from('push_config').select('dispatch_token').maybeSingle()
    if (!token || !cfg?.dispatch_token || !same(token, cfg.dispatch_token as string)) return json({ error: 'Unauthorized' }, 401)
    const parsed = Deliver.safeParse(await req.json().catch(() => null))
    if (!parsed.success) return json({ error: parsed.error.flatten().fieldErrors }, 400)
    const { source, id } = parsed.data

    const { data: row } = await admin.from(TABLES[source]).select('*').eq('id', id).maybeSingle()
    let ticket: Row | null = null
    if (source === 'support' && row) {
      const found = await admin.from('support_tickets').select('user_id,ticket_code,subject').eq('id', (row as Row).ticket_id as string).maybeSingle()
      ticket = found.data as Row | null
    }
    const planned = emailFor(source, row as Row | null, ticket)
    if (!planned) return json({ sent: false, reason: 'nothing_to_send' })
    // Re-check at dispatch too: the member may have switched the topic off after this email was queued.
    const kind = source === 'support' ? 'support_reply' : source === 'direct' ? 'team_message' : String((row as Row | null)?.kind ?? '')
    const { data: canSend, error: preferenceError } = await admin.rpc('notification_allowed', { _user: planned.userId, _channel: 'email', _kind: kind })
    if (preferenceError) return json({ error: 'Notification preferences could not be checked.' }, 500)
    if (canSend !== true) return json({ sent: false, reason: 'preference_disabled' })


    const { data: profile } = await admin.from('profiles').select('access_revoked,banned_at,name').eq('user_id', planned.userId).maybeSingle()
    if (profile?.access_revoked) return json({ sent: false, reason: 'access_revoked' })
    if (source === 'founding') {
      if (profile?.banned_at) return json({ sent: false, reason: 'access_revoked' })
      planned.data.firstName = String(profile?.name ?? '').trim().split(/\s+/)[0]?.slice(0, 60) ?? ''
    }
    const { data: account } = await admin.auth.admin.getUserById(planned.userId)
    const email = account?.user?.email
    if (!email) return json({ sent: false, reason: 'no_address' })

    try {
      const result = await sendTemplateEmail(planned.template, email, { templateData: planned.data, idempotencyKey: `${planned.key}-${planned.template}` })
      return json(result)
    } catch (e) {
      // Rate limits, an unverified domain or paused emails are states to wait out, not to retry around.
      if (e instanceof EmailAPIError) {
        console.error('email not sent', e.code, e.status)
        return json({ sent: false, reason: e.code })
      }
      throw e
    }
  } catch (e) {
    console.error('send-notification-email failed', e instanceof Error ? e.name : 'unknown error')
    return json({ error: 'Email could not be sent.' }, 500)
  }
})
