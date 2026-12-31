import type { TeamRole } from '@/lib/admin-users';

// Every team role reads support tickets, the Suggestion Box and member conversations; replying needs 'support' or 'messages'.
const READ_ONLY = ['support_read', 'messages_read'] as const;
/** Marketplace sections a team-only account may open, view-only (check_request_access refuses its writes). Wallet is deliberately absent. */
export const TEAM_BROWSE_PATHS: readonly string[] = ['/home', '/connecting', '/quotes', '/fast', '/dto', '/messages'];
export function teamPathAllowed(pathname: string) {
  return pathname === '/admin' || pathname.startsWith('/admin/') || TEAM_BROWSE_PATHS.includes(pathname);
}
// Mirror public.team_can; every operation is independently checked by the server.
export function teamCan(role: TeamRole | null, operation: string) {
  if (role === 'super_admin') return true;
  const permissions: Partial<Record<TeamRole, readonly string[]>> = {
    admin: ['directory', 'reports', 'support', 'messages', 'tasks', 'waitlist', 'activity', 'disputes', 'founding', 'payouts', ...READ_ONLY],
    moderator: ['reports', 'messages', ...READ_ONLY], support: ['support', 'messages', ...READ_ONLY], finance: ['finance', 'payouts', ...READ_ONLY],
  };
  return Boolean(role && permissions[role]?.includes(operation));
}
export function adminSectionAllowed(role: TeamRole | null, section: string) {
  const operations: Record<string, string> = {
    growth: 'directory', users: 'directory', reports: 'reports', activity: 'activity', revenue: 'finance',
    tasks: 'tasks', payouts: 'payouts', support: 'support_read', waitlist: 'waitlist',
    disputes: 'disputes', founding: 'founding',
  };
  // Team Management is the one section no capability grants.
  if (section === 'team') return role === 'super_admin';
  return Boolean(operations[section] && teamCan(role, operations[section]));
}
export function invitationLabel(result: string | null | undefined, hasIdentity: boolean) {
  if (result === 'requesting') return 'Provisioning / invitation request in progress';
  if (result === 'provisioned') return 'Identity provisioned · password-setup outcome unconfirmed';
  if (result === 'accepted') return 'Password-setup requested · email delivery unconfirmed';
  if (result === 'failed') return 'Invitation failed · retry available';
  if (result === 'unconfirmed') return 'Earlier invitation unconfirmed · retry available';
  return hasIdentity ? 'Identity provisioned · invitation not requested' : 'Employee record created · identity not provisioned';
}
export function invitationFailureDetail(detail: string | null | undefined) {
  if (!detail) return null;
  return /^(provisioning|password_setup|recording_request): code=[a-z_]{1,64}(; status=[1-5][0-9]{2})?$/.test(detail)
    ? detail : 'Failure detail withheld. Ask a Super Admin to review the retained logs.';
}
