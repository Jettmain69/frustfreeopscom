import { sessionAccessError } from "../_shared/session-access.ts";
import { createClient } from "npm:@supabase/supabase-js@2";
const headers = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
};
Deno.serve(async req => {
  if (req.method === "OPTIONS") return new Response(null, { headers });
  const reply = (message: string, status = 400) => Response.json({message}, {headers, status});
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
    const { id } = await req.json();
    const {data: row, error} = await caller.rpc("manage_employee", {op:"invite",payload:{id}});
    if (error || !row || row.status !== "pending" || row.linked) return reply("No permission or invitation is no longer pending.",403);
    const provider = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession:false } });
    if (!row.user_id) {
      const result = await provider.auth.admin.createUser({
        email:row.email, password:crypto.randomUUID()+crypto.randomUUID(), email_confirm:true,
        app_metadata:{account_kind:"employee",employee_id:row.id}
      });
      if (result.error) return reply("Cannot provision this email. Check for an existing account.");
    } else {
      const {data:{user}} = await provider.auth.admin.getUserById(row.user_id);
      if (user?.app_metadata.employee_id !== row.id || user.email?.toLowerCase() !== row.email) return reply("Employee identity mismatch.");
    }
    const sent = await provider.auth.resetPasswordForEmail(row.email, {redirectTo:new URL("/reset-password",redirect).href});
    return sent.error ? reply("Email delivery failed. Retry the invitation.") : reply("Invitation sent",200);
  } catch { return reply("Could not send invitation. Retry later.",503); }
});
