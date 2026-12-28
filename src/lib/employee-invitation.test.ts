import { describe, expect, it, vi } from 'vitest';
import { runEmployeeInvitation, safeInvitationFailure, type EmployeeInvitation, type InvitationDependencies } from '../../supabase/functions/invite-employee/lifecycle';
import { adminSectionAllowed, invitationFailureDetail, teamCan, teamPathAllowed } from './team-access';
vi.mock('@/integrations/supabase/client', () => ({ supabase: { functions: { invoke: vi.fn() } } }));

const seed = (): EmployeeInvitation => ({ id: 'employee-1', email: 'new.hire@private.test', user_id: null, status: 'pending', linked: false, invitation_attempt: 'attempt-1', invitation_attempt_at: new Date().toISOString() });
function scenario() {
  const initial = seed();
  const row = { ...initial };
  const identity = { id: 'identity-1', email: row.email, app_metadata: { account_kind: 'employee', employee_id: row.id } };
  const deps: InvitationDependencies = {
    current: vi.fn(async () => ({ ...row })),
    createIdentity: vi.fn(async () => { row.user_id = identity.id; return identity; }),
    readIdentity: vi.fn(async () => identity),
    record: vi.fn(async () => {}), requestPasswordSetup: vi.fn(async () => {}),
  };
  return { initial, row, identity, deps };
}
describe('employee invitation lifecycle', () => {
  it('creates an identity, records provisioning, then records the Auth request without claiming delivery', async () => {
    const { initial, deps } = scenario();
    const result = await runEmployeeInvitation(initial, deps);
    expect(result.outcome).toBe('accepted');
    expect(result.message).toContain('Email delivery is not confirmed');
    expect(deps.record).toHaveBeenNthCalledWith(1, 'provisioned', null);
    expect(deps.record).toHaveBeenNthCalledWith(2, 'accepted', null);
    expect(deps.requestPasswordSetup).toHaveBeenCalledWith('new.hire@private.test');
  });
  it('reuses the exact dedicated identity on resend rather than creating a duplicate', async () => {
    const { initial, row, identity, deps } = scenario(); row.user_id = identity.id;
    expect((await runEmployeeInvitation(initial, deps)).outcome).toBe('accepted');
    expect(deps.createIdentity).not.toHaveBeenCalled();
    expect(deps.readIdentity).toHaveBeenCalledWith(identity.id);
  });
  it('recovers a created-and-bound identity after losing the provisioning response', async () => {
    const { initial, row, identity, deps } = scenario();
    deps.createIdentity = vi.fn(async () => { row.user_id = identity.id; throw new Error('connection lost'); });
    expect((await runEmployeeInvitation(initial, deps)).outcome).toBe('accepted');
    expect(deps.readIdentity).toHaveBeenCalledWith(identity.id);
    expect(deps.createIdentity).toHaveBeenCalledTimes(1);
  });
  it('records sanitised provider rejection and sends no password email', async () => {
    const { initial, deps } = scenario();
    deps.createIdentity = vi.fn(async () => { throw { code: 'email_address_not_authorized', status: 422, message: 'private token and address' }; });
    expect((await runEmployeeInvitation(initial, deps)).outcome).toBe('failed');
    expect(deps.record).toHaveBeenCalledWith('failed', 'provisioning: code=email_address_not_authorized; status=422');
    expect(deps.requestPasswordSetup).not.toHaveBeenCalled();
  });
  it.each(['account_kind', 'employee_id', 'email', 'id'])('refuses identity mismatch in %s', async field => {
    const { initial, row, identity, deps } = scenario(); row.user_id = identity.id;
    if (field === 'account_kind') identity.app_metadata.account_kind = 'marketplace';
    else if (field === 'employee_id') identity.app_metadata.employee_id = 'someone-else';
    else if (field === 'email') identity.email = 'other@private.test';
    else identity.id = 'someone-else';
    expect((await runEmployeeInvitation(initial, deps)).outcome).toBe('failed');
    expect(deps.requestPasswordSetup).not.toHaveBeenCalled();
  });
  it.each(['expired', 'superseded', 'revoked', 'linked', 'invalid-time'])('refuses %s attempts before provisioning or email', async reason => {
    const { initial, row, deps } = scenario();
    if (reason === 'expired') row.invitation_attempt_at = new Date(Date.now() - 90_001).toISOString();
    if (reason === 'superseded') row.invitation_attempt = 'attempt-2';
    if (reason === 'revoked') row.status = 'revoked';
    if (reason === 'linked') row.linked = true;
    if (reason === 'invalid-time') row.invitation_attempt_at = 'invalid';
    expect((await runEmployeeInvitation(initial, deps)).outcome).toBe('failed');
    expect(deps.createIdentity).not.toHaveBeenCalled();
    expect(deps.requestPasswordSetup).not.toHaveBeenCalled();
  });
  it('rechecks revocation after provisioning and before the email request', async () => {
    const { initial, row, deps } = scenario();
    deps.record = vi.fn(async outcome => { if (outcome === 'provisioned') row.status = 'revoked'; });
    expect((await runEmployeeInvitation(initial, deps)).outcome).toBe('failed');
    expect(deps.requestPasswordSetup).not.toHaveBeenCalled();
  });
  it('records password-provider rejection separately from provisioning', async () => {
    const { initial, deps } = scenario();
    deps.requestPasswordSetup = vi.fn(async () => { throw { code: 'over_email_send_rate_limit', status: 429 }; });
    expect((await runEmployeeInvitation(initial, deps)).outcome).toBe('failed');
    expect(deps.record).toHaveBeenLastCalledWith('failed', 'password_setup: code=over_email_send_rate_limit; status=429');
  });
  it('does not claim success or resend after losing the outcome write', async () => {
    const { initial, deps } = scenario();
    deps.record = vi.fn(async outcome => { if (outcome === 'accepted') throw new Error('write lost'); });
    expect((await runEmployeeInvitation(initial, deps)).outcome).toBe('unconfirmed');
    expect(deps.requestPasswordSetup).toHaveBeenCalledTimes(1);
    expect(deps.record).not.toHaveBeenCalledWith('failed', expect.anything());
  });
  it('cannot proceed to email if provisioning outcome was not saved', async () => {
    const { initial, deps } = scenario(); deps.record = vi.fn(async () => { throw new Error('write lost'); });
    expect((await runEmployeeInvitation(initial, deps)).outcome).toBe('unconfirmed');
    expect(deps.requestPasswordSetup).not.toHaveBeenCalled();
  });
  it('withholds arbitrary provider text and unknown codes', () => {
    expect(safeInvitationFailure('provisioning', { code: 'secret-token', status: 500, message: 'password=secret' })).toBe('provisioning: code=provider_error; status=500');
    expect(invitationFailureDetail('Bearer secret-token')).toContain('withheld');
  });
});
describe('staff dashboard capabilities', () => {
  it.each([
    ['super_admin', ['team','users','founding','disputes','reports','activity','revenue','tasks','payouts','support','waitlist']],
    ['admin', ['users','founding','disputes','reports','activity','tasks','payouts','support','waitlist']],
    ['support', ['support']], ['moderator', ['reports','support']], ['finance', ['revenue','payouts','support']], ['verifier', []], [null, []],
  ] as const)('only exposes authorised sections for %s', (role, expected) => {
    const all = ['team','users','founding','disputes','reports','activity','revenue','tasks','payouts','support','waitlist'];
    expect(all.filter(s => adminSectionAllowed(role, s))).toEqual(expected);
    expect(adminSectionAllowed(role, 'unknown')).toBe(false);
  });
  it('keeps messaging separate from directory and finance access', () => {
    expect(teamCan('support', 'messages')).toBe(true);
    expect(teamCan('support', 'directory')).toBe(false);
    expect(teamCan('admin', 'finance')).toBe(false);
    expect(teamCan('admin', 'payouts')).toBe(true);
    expect(adminSectionAllowed('admin', 'team')).toBe(false);
    expect(adminSectionAllowed('finance', 'team')).toBe(false);
    expect(teamCan('verifier', 'messages')).toBe(false);
  });
  it('lets every team role read Support and member conversations, while replying stays with the teams that hold it', () => {
    for (const role of ['admin', 'support', 'moderator', 'finance'] as const) {
      expect(teamCan(role, 'support_read')).toBe(true);
      expect(teamCan(role, 'messages_read')).toBe(true);
    }
    expect(teamCan('finance', 'support')).toBe(false);
    expect(teamCan('moderator', 'support')).toBe(false);
    expect(teamCan('finance', 'messages')).toBe(false);
    expect(teamCan('verifier', 'support_read')).toBe(false);
  });
  it('opens only the browse sections and Admin to a team-only account, never Wallet or account pages', () => {
    for (const path of ['/home', '/connecting', '/quotes', '/fast', '/dto', '/messages', '/admin', '/admin/support', '/admin/suggestions']) expect(teamPathAllowed(path)).toBe(true);
    for (const path of ['/wallet', '/dashboard', '/client-tools', '/settings', '/payout-setup', '/suggestions', '/support', '/upgrade', '/administrator']) expect(teamPathAllowed(path)).toBe(false);
  });
});