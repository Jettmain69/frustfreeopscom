import { createClient } from 'npm:@supabase/supabase-js@2'
import { authenticateCronRequest } from '../_shared/cron-auth.ts'
import { onboardingStore, refreshStaleCountries } from '../_shared/payout-onboarding.ts'
import { whop, whopKey } from '../_shared/whop-payouts.ts'

// Called hourly by the managed schedule only. Creates due deadline and phase reminders for every worker
// with ongoing work; the notification triggers then push them to phones, so nothing is sent from here.
Deno.serve(async (req) => {
  const denied = authenticateCronRequest(req)
  if (denied) return denied
  try {
    const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
    const { data: drafts, error: draftError } = await admin.rpc('generate_recurring_drafts_internal')
    if (draftError) throw draftError
    const { data: expired, error: expireError } = await admin.rpc('expire_dashtask_posts')
    if (expireError) throw expireError
    const { error: hourlyError } = await admin.rpc('sync_hourly_work')
    if (hourlyError) throw hourlyError
    const { data, error } = await admin.rpc('sync_all_reminders')
    if (error) throw error
    // Read-only: keeps Whop's country answers current. A failure here never fails the reminders.
    const key = whopKey(), companyId = Deno.env.get('WHOP_COMPANY_ID')
    if (key && companyId) await refreshStaleCountries(onboardingStore(admin), path => whop(path, key), companyId).catch(() => console.error('Country check refresh failed'))
    return new Response(JSON.stringify({ created: data ?? 0, drafts: drafts ?? 0, expired: expired ?? 0 }), { headers: { 'Content-Type': 'application/json' } })
  } catch (e) {
    console.error('reminder-sweep failed', e instanceof Error ? e.message : 'unknown error')
    return new Response(JSON.stringify({ error: 'Reminder check failed.' }), { status: 500, headers: { 'Content-Type': 'application/json' } })
  }
})
