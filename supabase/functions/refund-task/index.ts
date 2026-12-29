import { liveRecordError, moneyStartError } from '../_shared/whop-live.ts'
import { sessionAccessError } from '../_shared/session-access.ts'
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { createClient } from 'npm:@supabase/supabase-js@2';
import { z } from 'npm:zod@3';
import { issueOrFindRefund, whopRequest, type RefundRequest } from '../_shared/whop-refunds.ts';

const Body = z.union([z.object({ task_id: z.string().uuid() }), z.object({ action: z.literal('configure') })]);
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);
  const url = Deno.env.get('SUPABASE_URL'), anon = Deno.env.get('SUPABASE_ANON_KEY'), service = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  const key = Deno.env.get('WHOP_API_KEY'), company = Deno.env.get('WHOP_COMPANY_ID');
  if (!url || !anon || !service || !key || !company) return json({ error: 'Automatic refunds are not configured.' }, 503);
  const auth = req.headers.get('Authorization');
  if (!auth?.startsWith('Bearer ')) return json({ error: 'Sign in to request a refund.' }, 401);
  const client = createClient(url, anon, { global: { headers: { Authorization: auth } } });
  const { data: claims, error: authError } = await client.auth.getClaims(auth.slice(7));
  if (authError || !claims?.claims?.sub) return json({ error: 'Sign in to request a refund.' }, 401);
  const sessionError = await sessionAccessError(client)
  if (sessionError) return json({ error: sessionError }, 401)
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return json({ error: 'A valid task is required.' }, 400);
  const admin = createClient(url, service);
  if ('action' in parsed.data) {
    const { data: owner, error } = await admin.from('platform_owner').select('user_id').eq('singleton', true).maybeSingle();
    if (error || owner?.user_id !== claims.claims.sub) return json({ error: 'Only the primary owner can configure refunds.' }, 403);
    try {
      // Verify access without moving money, then extend the existing webhook without replacing its signing secret.
      await whopRequest(key, '/refunds?first=1');
      const query = new URLSearchParams({ account_id: company, first: '100' });
      const result = await whopRequest(key, `/webhooks?${query}`);
      const endpoint = `${url.replace(/\/$/, '')}/functions/v1/whop-webhook`;
      const hooks = Array.isArray(result.data) ? result.data.filter((hook: { url: string }) => hook.url === endpoint) : [];
      if (!hooks.length) return json({ error: 'The existing Whop webhook was not found. Enable refund.created and refund.updated on your Whop webhook.' }, 409);
      for (const hook of hooks) {
        if (!hook.enabled) throw new Error('The Whop webhook is disabled. Enable it in Whop before using automatic refunds.');
        const events = [...new Set([...(Array.isArray(hook.events) ? hook.events : []), 'refund.created', 'refund.updated'])];
        if (events.length !== hook.events?.length) return json({ error: 'Enable refund.created and refund.updated in your live Whop webhook. No webhook was changed.' }, 409);
      }
      return json({ ready: true, refund_events: ['refund.created', 'refund.updated'] });
    } catch (e) { return json({ error: e instanceof Error ? e.message : 'Whop refund setup could not be checked.' }, 502); }
  }
  const locked = await moneyStartError(admin, claims.claims.sub as string); if (locked) return json({ error: locked }, 503);
  const historical = await liveRecordError(admin, 'tasks', parsed.data.task_id); if (historical) return json({ error: historical }, 409);
  let request: RefundRequest | null = null;
  try {
    const result = await client.rpc('request_task_refund', { _task_id: parsed.data.task_id });
    if (result.error || !result.data) return json({ error: result.error?.message ?? 'Refund request not found.' }, 409);
    request = result.data as RefundRequest;
    if (request.status === 'completed') return json({ status: 'completed', amount: Number(request.amount) });
    const { error: startError } = await admin.rpc('start_task_refund_internal', { _id: request.id, _baseline: 0 });
    if (startError) throw new Error('Could not start refund tracking.');
    const refund = await issueOrFindRefund(key, company, request);
    const failure = refund && ['failed', 'canceled', 'requires_action'].includes(refund.status) ? 'Whop could not complete this refund. Check the payment in Whop.' : null;
    const { data, error } = await admin.rpc('finish_task_refund_internal', {
      _id: request.id, _payment_id: request.payment_id, _currency: 'usd',
      _refunded_amount: refund?.status === 'succeeded' ? Number(request.amount) : 0, _error: failure,
    });
    if (error) throw new Error('Whop refund was submitted, but confirmation is still pending. Please retry safely.');
    if (failure) return json({ error: failure }, 502);
    return json({ status: data.status, amount: Number(request.amount) });
  } catch (e) {
    const error = e instanceof Error ? e.message : 'Whop refund could not be completed. Please retry.';
    if (request) {
      const { error: recordError } = await admin.rpc('finish_task_refund_internal', { _id: request.id, _payment_id: request.payment_id, _currency: 'usd', _refunded_amount: 0, _error: error });
      // The refund request keeps its stable key, so a retry finds any refund Whop already made instead of issuing another.
      if (recordError) console.error('refund outcome not recorded', request.id, recordError.message);
    }
    return json({ error }, 502);
  }
});