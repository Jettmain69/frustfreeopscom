import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors'
import { createClient } from 'npm:@supabase/supabase-js@2'
import { z } from 'npm:zod@3'

// Members can only read their own files in profile-avatars. This hands a signed-in member
// short-lived links to pictures that are currently set as someone's profile picture, and nothing else.
const BUCKET = 'profile-avatars'
const PATH = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/avatar-[0-9]+\.(png|jpg|webp)$/
const Body = z.object({ paths: z.array(z.string().regex(PATH)).min(1).max(50) })
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  try {
    const auth = req.headers.get('Authorization')
    if (!auth?.startsWith('Bearer ')) return json({ error: 'Unauthorized' }, 401)
    const url = Deno.env.get('SUPABASE_URL')!
    const userClient = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, { global: { headers: { Authorization: auth } } })
    const { data: claims, error: authError } = await userClient.auth.getClaims(auth.slice(7))
    if (authError || (await userClient.rpc('member_access')).data !== true || !claims?.claims?.sub || claims.claims.role !== 'authenticated') return json({ error: 'Unauthorized' }, 401)

    const parsed = Body.safeParse(await req.json().catch(() => null))
    if (!parsed.success) return json({ error: parsed.error.flatten().fieldErrors }, 400)
    const wanted = [...new Set(parsed.data.paths)]

    const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
    const { data: rows, error } = await admin.from('profiles').select('avatar_url').in('avatar_url', wanted)
    if (error) throw error
    const current = (rows ?? []).map(r => r.avatar_url as string)
    const links: Record<string, string> = {}
    if (current.length) {
      const { data: signed, error: signError } = await admin.storage.from(BUCKET).createSignedUrls(current, 3600)
      if (signError) throw signError
      for (const s of signed ?? []) if (s.path && s.signedUrl && !s.error) links[s.path] = s.signedUrl
    }
    return json({ links })
  } catch (e) {
    console.error('avatar-links failed', e instanceof Error ? e.message : 'unknown error')
    return json({ error: 'Pictures could not be loaded.' }, 500)
  }
})
