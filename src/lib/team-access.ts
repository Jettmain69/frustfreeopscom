import type { TeamRole } from '@/lib/admin-users';

// Mirror public.team_can; every operation is independently checked by the server.
export function teamCan(role: TeamRole | null, operation: string) {
  if (role === 'super_admin') return true;
  const permissions: Partial<Record<TeamRole, readonly string[]>> = {
    admin: ['directory', 'reports', 'support', 'messages', 'tasks', 'waitlist', 'activity', 'disputes', 'founding', 'payouts'],
    moderator: ['reports', 'messages'], support: ['support', 'messages'], finance: ['finance', 'payouts'],
  };
  return Boolean(role && permissions[role]?.includes(operation));
}
export function adminSectionAllowed(role: TeamRole | null, section: string) {
  const operations: Record<string, string> = {
    users: 'directory', reports: 'reports', activity: 'activity', revenue: 'finance',
    tasks: 'tasks', payouts: 'payouts', support: 'support', waitlist: 'waitlist',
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