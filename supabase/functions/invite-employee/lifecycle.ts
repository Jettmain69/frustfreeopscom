export type EmployeeInvitation = {
  id: string; email: string; user_id: string | null; status: string; linked: boolean;
  invitation_attempt: string; invitation_attempt_at: string;
};
export type EmployeeIdentity = {
  id: string; email?: string; app_metadata: Record<string, unknown>;
};
export type InvitationOutcome = 'provisioned' | 'failed' | 'accepted';
export type InvitationDependencies = {
  current: () => Promise<EmployeeInvitation>;
  createIdentity: (row: EmployeeInvitation) => Promise<EmployeeIdentity>;
  readIdentity: (id: string) => Promise<EmployeeIdentity>;
  record: (outcome: InvitationOutcome, detail: string | null) => Promise<void>;
  requestPasswordSetup: (email: string) => Promise<void>;
};

// Keep only recognised provider codes and HTTP status, never arbitrary provider text.
const safeCodes = new Set([
  'unexpected_failure', 'email_exists', 'user_already_exists', 'email_address_invalid',
  'email_address_not_authorized', 'over_email_send_rate_limit', 'over_request_rate_limit',
  'hook_timeout', 'hook_timeout_after_retry', 'hook_error', 'request_timeout',
  'identity_mismatch', 'invitation_not_current', 'identity_not_bound', 'outcome_not_saved',
]);
export function safeInvitationFailure(stage: string, error: unknown) {
  const failure = error && typeof error === 'object' ? error as { code?: unknown; status?: unknown } : {};
  const code = typeof failure.code === 'string' && safeCodes.has(failure.code) ? failure.code : 'provider_error';
  const status = typeof failure.status === 'number' && Number.isInteger(failure.status) && failure.status >= 100 && failure.status <= 599 ? `; status=${failure.status}` : '';
  return `${stage}: code=${code}${status}`;
}
function verifyIdentity(row: EmployeeInvitation, identity: EmployeeIdentity) {
  if (identity.id !== row.user_id || identity.email?.toLowerCase() !== row.email ||
    identity.app_metadata.account_kind !== 'employee' || identity.app_metadata.employee_id !== row.id) {
    throw { code: 'identity_mismatch' };
  }
}

export async function runEmployeeInvitation(initial: EmployeeInvitation, deps: InvitationDependencies) {
  let stage = 'provisioning';
  const current = async () => {
    const row = await deps.current();
    const age = Date.now() - Date.parse(row.invitation_attempt_at);
    if (row.id !== initial.id || row.email !== initial.email || row.invitation_attempt !== initial.invitation_attempt ||
      row.status !== 'pending' || row.linked || !Number.isFinite(age) || age < 0 || age >= 90_000) throw { code: 'invitation_not_current' };
    return row;
  };
  try {
    let row = await current();
    let identity: EmployeeIdentity;
    if (row.user_id) identity = await deps.readIdentity(row.user_id);
    else {
      try { identity = await deps.createIdentity(row); }
      catch (error) {
        // A lost response may still have created and bound the identity atomically.
        row = await current();
        if (!row.user_id) throw error;
        identity = await deps.readIdentity(row.user_id);
      }
      row = await current();
      if (!row.user_id) throw { code: 'identity_not_bound' };
    }
    verifyIdentity(row, identity);
    await deps.record('provisioned', null);
    stage = 'password_setup';
    // Recheck the attempt and reservation immediately before the external side effect.
    row = await current();
    verifyIdentity(row, identity);
    await deps.requestPasswordSetup(row.email);
    stage = 'recording_request';
    await deps.record('accepted', null);
    return { status: 200, outcome: 'accepted', message: 'Password-setup request accepted. Email delivery is not confirmed.' };
  } catch (error) {
    const detail = safeInvitationFailure(stage, error);
    // A success whose outcome could not be saved stays uncertain, not a false send failure.
    if (stage !== 'recording_request') {
      try { await deps.record('failed', detail); }
      catch { return { status: 503, outcome: 'unconfirmed', message: 'Invitation outcome could not be saved. Refresh the record before retrying.' }; }
    }
    return {
      status: 503, outcome: stage === 'recording_request' ? 'unconfirmed' : 'failed',
      message: stage === 'recording_request' ? 'Password-setup request outcome is unconfirmed. Refresh before retrying.' : 'Invitation failed. Review the sanitised failure code in Team Management before retrying.',
    };
  }
}