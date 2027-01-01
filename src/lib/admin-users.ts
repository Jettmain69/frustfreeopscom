import { memberRoleLabel } from "@/lib/member-wording";
import type { AppRole } from '@/contexts/auth-context';
import type { Enums } from '@/integrations/supabase/types';

export type TeamRole = Enums<'team_role'>;
export const TEAM_ROLES: TeamRole[] = ['super_admin', 'admin', 'support', 'verifier', 'moderator', 'finance'];
export const teamRoleLabel = (role: string) => role === 'super_admin' ? 'Super-admin' : role.charAt(0).toUpperCase() + role.slice(1);
export type AdminUser = {
  user_id: string; name: string; email: string; role: AppRole | null;
  team_role: TeamRole | null; verification_status: string;
  rating_avg: number; created_at: string;
  main_role?: AppRole | null; last_seen_at?: string; membership_code?: string; account_status?: string;
  plan?: 'free' | 'pro';
  payment_method_on_file?: boolean;
  access_revoked?: boolean;
  banned_at?: string | null;
  banned_reason?: string | null;
};
export type UserDirectory = { users: AdminUser[]; total: number; can_manage_team: boolean };

/** Mirrors admin_ban_user: a ban needs a reason of 5 to 1000 characters. */
export const BAN_REASON_MAX = 1000;
export function banReasonError(reason: string) {
  const length = reason.trim().length;
  if (length < 5) return 'Give a reason for the ban (at least 5 characters).';
  if (length > BAN_REASON_MAX) return `Keep the reason under ${BAN_REASON_MAX} characters.`;
  return null;
}

// Quote every field and neutralize formulas before opening user-supplied data in spreadsheets.
export function csvCell(value: string | number | null) {
  const text = String(value ?? '');
  const safe = /^[\s]*[=+\-@]/.test(text) || /^[\t\r\n]/.test(text) ? `'${text}` : text;
  return `"${safe.replace(/"/g, '""')}"`;
}
export function usersCsv(users: AdminUser[]) {
  const headers = ['name', 'email', 'role', 'team_role', 'verification_status', 'rating', 'signup_date', 'main_role', 'subscription', 'account_status', 'founding_number', 'last_active'];
  return '\uFEFF' + [headers.map(csvCell).join(','), ...users.map(u =>
    [u.name, u.email, memberRoleLabel(u.role, ""), u.team_role, u.verification_status, u.rating_avg, u.created_at, memberRoleLabel(u.main_role, "Review"), u.plan ?? "free", u.account_status ?? "", u.membership_code ?? "", u.last_seen_at ?? ""].map(csvCell).join(','))].join('\r\n');
}
export async function deliverUsersCsv(blob: Blob, filename: string) {
  const file = new File([blob], filename, { type: blob.type });
  if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file], title: filename }); return; }
    catch (error) { if ((error as DOMException).name === 'AbortError') return; }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}