import { FALLBACK_REFRESH_MS } from '@/lib/refresh';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/contexts/auth-context';
import { supabase } from '@/integrations/supabase/client';
import type { SpendingRecord } from '@/lib/client-tools';
export function useClientToolsSummary() {
  const { user, role } = useAuth();
  return useQuery({ queryKey: ['client-tools', 'summary', user?.id], enabled: !!user && role === 'client', refetchInterval: FALLBACK_REFRESH_MS, queryFn: async () => { const { data, error } = await supabase.rpc('client_tools_summary'); if (error) throw error; return data as unknown as { templates: number; schedules: number; preferred: number; activity: number; drafts: number; no_picks: number }; } });
}
export function useTemplates() {
  const { user, role } = useAuth();
  return useQuery({ queryKey: ['client-tools', 'templates', user?.id], enabled: !!user && role === 'client', queryFn: async () => { if (!user) throw new Error('Sign in required'); const { data, error } = await supabase.from('task_templates').select('*').eq('client_id', user.id).order('updated_at', { ascending: false }); if (error) throw error; return data; } });
}
export function useSchedules() {
  const { user, role } = useAuth();
  return useQuery({ queryKey: ['client-tools', 'schedules', user?.id], enabled: !!user && role === 'client', refetchInterval: FALLBACK_REFRESH_MS, queryFn: async () => { if (!user) throw new Error('Sign in required'); const { data, error } = await supabase.from('recurring_task_schedules').select('*').eq('client_id', user.id).order('created_at', { ascending: false }); if (error) throw error; return data; } });
}
export function useClientDrafts() {
  const { user, role } = useAuth();
  return useQuery({ queryKey: ['client-tools', 'drafts', user?.id], enabled: !!user && role === 'client', refetchInterval: FALLBACK_REFRESH_MS, queryFn: async () => { if (!user) throw new Error('Sign in required'); const { data, error } = await supabase.from('client_task_drafts').select('*').eq('client_id', user.id).order('created_at', { ascending: false }); if (error) throw error; return data; } });
}
export function useSpending() {
  const { user, role, profile } = useAuth();
  return useQuery({ queryKey: ['client-tools', 'spending', user?.id], enabled: !!user && role === 'client' && profile?.plan === 'pro', queryFn: async () => { const { data, error } = await supabase.rpc('client_spending_records'); if (error) throw error; return data as unknown as SpendingRecord[]; } });
}
export function useRefreshTools() { const qc = useQueryClient(); return async () => { await Promise.all([qc.invalidateQueries({ queryKey: ['client-tools'] }), qc.invalidateQueries({ queryKey: ['favorite-workers'] }), qc.invalidateQueries({ queryKey: ['notifications'] })]); }; }

export function useUnreconciledPaymentCount() { const { user, role, profile } = useAuth(); return useQuery({ queryKey: ['client-tools', 'unreconciled', user?.id], enabled: !!user && role === 'client' && profile?.plan === 'pro', queryFn: async () => { const { data, error } = await supabase.rpc('client_unreconciled_payment_count'); if (error) throw error; return data; } }); }
