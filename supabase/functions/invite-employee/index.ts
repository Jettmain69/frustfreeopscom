import { sessionAccessError } from "../_shared/session-access.ts";
import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { z } from "npm:zod@3.25.76";
import { runEmployeeInvitation, type EmployeeInvitation } from "./lifecycle.ts";
const input = z.object({ id: z.string().uuid() }).strict();
Deno.serve(async req => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  const reply = (message: string, status = 400) => Response.json({message}, {headers: corsHeaders, status});
  if (req.method !== "POST") return reply("POST required",405);
  const url = Deno.env.get("SUPABASE_URL")!;
  const redirect = Deno.env.get("TEAM_APP_ORIGIN");
  if (!redirect || !redirect.startsWith("https://")) return reply("Team invitation origin is not configured.",503);
  try {
    const caller = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, {
      global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } }
    });
    const sessionError = await sessionAccessError(caller);
    if (sessionError) return reply(sessionError,403);
    const parsed = input.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return reply("Choose a valid employee record.");
    const { id } = parsed.data;
    const {data: row, error} = await caller.rpc("manage_employee", {op:"invite",payload:{id}});
    if (error || !row || row.status !== "pending" || row.linked) return reply("No permission or invitation is no longer pending.",403);
    const initial = row as EmployeeInvitation;
    // Bound each provider request so an old execution cannot run indefinitely past its lease.
    const provider = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
      auth: { persistSession:false },
      global: { fetch: (input, init) => fetch(input, { ...init, signal: AbortSignal.timeout(20_000) }) },
    });
    const result = await runEmployeeInvitation(initial, {
      current: async () => {
        const { data, error } = await caller.rpc("manage_employee", {op:"list"});
        if (error) throw { code: 'invitation_not_current' };
        const latest = (data as EmployeeInvitation[]).find(e => e.id === id);
        if (!latest || latest.status !== 'pending' || latest.linked || latest.invitation_attempt !== initial.invitation_attempt ||
          !latest.invitation_attempt_at || Date.now() - Date.parse(latest.invitation_attempt_at) >= 90_000) {
          throw { code: 'invitation_not_current' };
        }
        return latest;
      },
      createIdentity: async reservation => {
        const { data, error } = await provider.auth.admin.createUser({
          email:reservation.email, password:crypto.randomUUID()+crypto.randomUUID(), email_confirm:true,
          app_metadata:{account_kind:"employee",employee_id:reservation.id},
        });
        if (error) throw error;
        if (!data.user) throw { code: 'identity_not_bound' };
        return data.user;
      },
      readIdentity: async userId => {
        const { data, error } = await provider.auth.admin.getUserById(userId);
        if (error) throw error;
        if (!data.user) throw { code: 'identity_mismatch' };
        return data.user;
      },
      record: async (outcome, detail) => {
        const { error } = await provider.rpc('employee_delivery_result', {employee_id:id, attempt:initial.invitation_attempt, outcome, detail});
        if (error) throw { code: 'outcome_not_saved' };
      },
      requestPasswordSetup: async email => {
        const { error } = await provider.auth.resetPasswordForEmail(email, {redirectTo:new URL("/reset-password",redirect).href});
        if (error) throw error;
      },
    });
    return Response.json(result, { headers: corsHeaders, status: result.status });
  } catch { return reply("Could not send invitation. Retry later.",503); }
});
