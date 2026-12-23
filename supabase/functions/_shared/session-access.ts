import type { SupabaseClient } from 'npm:@supabase/supabase-js@2'

/** Verify the live session, authenticator assurance and active account before an Edge Function uses a privileged client. */
export async function sessionAccessError(client: SupabaseClient): Promise<string | null> {
  const { error } = await client.rpc('assert_workspace_access')
  return error ? 'Your session has ended, needs an authenticator code, or your account is inactive. Sign in again to continue.' : null
}
