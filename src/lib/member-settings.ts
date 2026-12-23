import { supabase } from "@/integrations/supabase/client";
import type { Json } from "@/integrations/supabase/types";

export type Member = {
  first_name: string | null;
  last_name: string | null;
  addresses: { type: string; address: string }[];
  billing: { address?: string; tax?: string };
  restricted: boolean;
  share_presence: boolean;
  email_alerts: boolean;
  projects: boolean;
  payments: boolean;
  messages: boolean;
  blocked: { id: string; name: string }[];
  logins: { signed_in_at: string; device: string | null }[];
  deletion_requested_at: string | null;
};
export async function account(action: string, payload: Json = {}) {
  const { data, error } = await supabase.rpc("account_settings", { action, payload });
  if (error) throw new Error(error.message);
  return data as unknown as Member;
}
