import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
export async function requireLivePayments(): Promise<boolean> {
  const { data, error } = await supabase.rpc('live_money_enabled');
  if (!error && data === true) return true;
  toast.error('Live payments are paused pending founder approval of a controlled production test.');
  return false;
}
