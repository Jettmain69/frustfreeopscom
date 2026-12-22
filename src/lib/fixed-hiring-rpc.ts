import { supabase } from "@/integrations/supabase/client";

// Local signatures from 0153_fixed_price_hiring; generated Cloud types omit these RPCs.
type FixedHiringArgs = {
  fixed_board: { _ids: string[] };
  my_fixed_projects: undefined;
  configure_fixed_call: { _post: string; _required: boolean; _url: string };
  fixed_decision: { _task: string; _worker: string; _action: string; _price: number; _note?: string; _call_completed?: boolean };
};
export function fixedHiringRpc<Name extends keyof FixedHiringArgs>(name: Name, args?: FixedHiringArgs[Name]) {
  const rpc = supabase.rpc as unknown as (name: Name, args?: FixedHiringArgs[Name]) => ReturnType<typeof supabase.rpc>;
  return rpc.call(supabase, name, args);
}