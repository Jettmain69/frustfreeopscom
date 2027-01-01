import { sessionAccessError } from '../_shared/session-access.ts'
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors'
import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2'
import { z } from 'npm:zod@3'
import { sendPush, vapidKeys, type VapidKeys } from './webpush.ts'
import { professionalWording } from '../_shared/member-wording.ts'

// GET  -> the public key browsers need to subscribe (safe to share).
// POST -> either the database asking to deliver one notification row (x-push-token), or a signed-in member's own test push.
const SUBJECT = 'https://frustfreeops.com'
const Deliver = z.object({ source: z.enum(['task', 'quote', 'direct', 'account']), id: z.string().uuid() })
const Test = z.object({ test: z.literal(true) })
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })

let cached: Promise<VapidKeys> | null = null
const keys = () => {
  const seed = Deno.env.get('VAPID_PRIVATE_KEY_SEED')
  if (!seed) throw new Error('push key is not configured')
  return (cached ??= vapidKeys(seed))
}
const same = (a: string, b: string) => {
  if (a.length !== b.length) return false
  let diff = 0
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i)
  return diff === 0
}
const cut = (s: unknown, n: number) => String(s ?? '').slice(0, n)

type Admin = SupabaseClient
type Message = { title: string; body: string; url: string; tag: string }

async function deliver(admin: Admin, userId: string, message: Message) {
  const { data: devices, error } = await admin.rpc('active_push_subscriptions', { _user_id: userId })
  if (error) throw error
  const k = await keys()
  let sent = 0
  const gone: string[] = []
  await Promise.all((devices ?? []).map(async (d: Record<string, unknown>) => {
    try {
      const status = await sendPush(d as unknown as { endpoint: string; p256dh: string; auth: string }, message, k, SUBJECT)
      if (status >= 200 && status < 300) sent++
      else if (status === 404 || status === 410 || status === 400) gone.push(d.id as string)
      else console.error('push service refused', status)
    } catch (e) { console.error('push send failed', e instanceof Error ? e.name : 'unknown') }
  }))
  if (gone.length) await admin.from('push_subscriptions').delete().in('id', gone)
  return { devices: devices?.length ?? 0, sent }
}

async function messageFor(admin: Admin, source: 'task' | 'quote' | 'direct' | 'account', id: string): Promise<{ userId: string; message: Message; kind: string } | null> {
  if (source === 'task') {
    const { data } = await admin.from('worker_notifications').select('worker_id,task_id,title,body,kind,read_at,cleared_at').eq('id', id).maybeSingle()
    if (!data || data.read_at || data.cleared_at) return null
    return { userId: data.worker_id as string, kind: String(data.kind), message: { title: cut(data.title, 120), body: cut(data.body, 300), url: '/dashboard', tag: `task-${id}` } }
  }
  if (source === 'quote') {
    const { data } = await admin.from('quote_notifications').select('user_id,title,body,kind,read_at,cleared_at').eq('id', id).maybeSingle()
    if (!data || data.read_at || data.cleared_at) return null
    return { userId: data.user_id as string, kind: String(data.kind), message: { title: cut(data.title, 120), body: cut(data.body, 300), url: '/quotes', tag: `quote-${id}` } }
  }
  if (source === 'account') {
    const { data } = await admin.from('account_notifications').select('user_id,title,body,link,kind,read_at,cleared_at').eq('id', id).maybeSingle()
    if (!data || data.read_at || data.cleared_at) return null
    const link = String(data.link ?? '')
    return { userId: data.user_id as string, kind: String(data.kind), message: { title: cut(data.title, 120), body: cut(data.body, 300), url: /^\/[a-z0-9/_#?=&-]*$/i.test(link) ? link : '/dashboard', tag: `account-${id}` } }
  }
  const { data } = await admin.from('direct_messages').select('member_id,from_staff,read_at').eq('id', id).maybeSingle()
  if (!data || !data.from_staff || data.read_at) return null
  // The message text stays inside the app; the push only says there is one.
  return { userId: data.member_id as string, kind: 'team_message', message: { title: 'New message from the FrustFreeOps team', body: 'Open Messages to read and reply.', url: '/messages', tag: 'team-message' } }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  try {
    if (req.method === 'GET') return json({ publicKey: (await keys()).publicKey })
    if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405)
    const url = Deno.env.get('SUPABASE_URL')!
    const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
    const raw = await req.json().catch(() => null)

    const token = req.headers.get('x-push-token')
    if (token) {
      const { data: cfg } = await admin.from('push_config').select('dispatch_token').maybeSingle()
      if (!cfg?.dispatch_token || !same(token, cfg.dispatch_token as string)) return json({ error: 'Unauthorized' }, 401)
      const parsed = Deliver.safeParse(raw)
      if (!parsed.success) return json({ error: parsed.error.flatten().fieldErrors }, 400)
      const found = await messageFor(admin, parsed.data.source, parsed.data.id)
      if (!found) return json({ sent: 0 })
      const { data: canSend, error: preferenceError } = await admin.rpc('notification_allowed', { _user: found.userId, _channel: 'push', _kind: found.kind })
      if (preferenceError) return json({ error: 'Notification preferences could not be checked.' }, 500)
      if (canSend !== true) return json({ sent: 0, reason: 'preference_disabled' })

      const message = { ...found.message, body: cut(professionalWording(found.message.body), 300), title: parsed.data.source === 'account' ? cut(professionalWording(found.message.title), 120) : found.message.title }
      return json(await deliver(admin, found.userId, message))
    }

    const auth = req.headers.get('Authorization')
    if (!auth?.startsWith('Bearer ')) return json({ error: 'Unauthorized' }, 401)
    const userClient = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, { global: { headers: { Authorization: auth } } })
    const { data: claims, error: authError } = await userClient.auth.getClaims(auth.slice(7))
    if (authError || !claims?.claims?.sub || claims.claims.role !== 'authenticated') return json({ error: 'Unauthorized' }, 401)
    const sessionError = await sessionAccessError(userClient)
    if (sessionError) return json({ error: sessionError }, 401)
    const parsed = Test.safeParse(raw)
    if (!parsed.success) return json({ error: parsed.error.flatten().fieldErrors }, 400)
    return json(await deliver(admin, claims.claims.sub as string, { title: 'Notifications are on', body: 'This is how FrustFreeOps alerts will appear on this device.', url: '/settings#notifications', tag: 'push-test' }))
  } catch (e) {
    console.error('send-push failed', e instanceof Error ? e.message : 'unknown error')
    return json({ error: 'Notification could not be sent.' }, 500)
  }
})
