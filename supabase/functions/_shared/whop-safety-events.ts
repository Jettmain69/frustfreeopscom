import { runPayoutOnboarding, onboardingStore } from './payout-onboarding.ts';
type LookupResult = { data: Record<string, string> | null; error: unknown };
type Query = PromiseLike<{ error: unknown }> & { eq: (column: string, value: unknown) => Query; maybeSingle: () => PromiseLike<LookupResult>; single: () => PromiseLike<LookupResult> };
type SafetyStore = { rpc: (name: string, args: Record<string, unknown>) => PromiseLike<{ data?: unknown; error: unknown }>; from: (table: string) => { select: (columns: string) => Query; update: (fields: Record<string, unknown>) => Query } };
export const ACCOUNT_EVENTS = ['account.updated', 'account.deleted', 'verification.succeeded', 'identity_profile.approved', 'identity_profile.rejected', 'identity_profile.needs_action', 'identity_profile.updated', 'payout_account.status_updated', 'payout_method.created'];
export const DISPUTE_EVENTS = ['dispute.created', 'dispute.updated', 'dispute_alert.created'];
export const isSafetyEvent = (type: string) => ACCOUNT_EVENTS.includes(type) || DISPUTE_EVENTS.includes(type);
type Reader = (path: string, key: string) => Promise<Record<string, unknown>>;
type Result = { status: number; body: Record<string, unknown> };
// Non-monetary safety events must still apply restrictions while the founder's money switch is off.
export async function handleWhopSafetyEvent(type: string, data: Record<string, unknown>, scope: string, companyId: string, admin: SafetyStore, read: Reader, billingKey?: string, payoutKey?: string): Promise<Result> {
  let revision: unknown = null;
  const hold = async (reference: string, worker: string | null, task: string | null, active: boolean, reason: string) => {
    const { data: next, error } = await admin.rpc('transition_whop_dispute', { _expected: revision, _reference: reference, _worker_id: worker, _task_id: task, _active: active, _reason: reason });
    if (error || !next) throw new Error('Financial restriction could not be recorded');
    revision = next;
  };
  if (ACCOUNT_EVENTS.includes(type)) {
    // payout_method.created: data.id is the method, so only the account id identifies the worker.
    const candidate = type.startsWith('account.') ? data.id : data.account_id ?? data.company_id ?? scope;
    if (typeof candidate !== 'string' || !/^biz_[A-Za-z0-9]+$/.test(candidate)) return { status: 503, body: { error: 'Account event requires authoritative account identification' } };
    if (scope !== companyId && scope !== candidate) return { status: 400, body: { error: 'Account event scope mismatch' } };
    if (candidate === companyId) return { status: 200, body: { ignored: true, reason: 'Platform eligibility is rechecked before every withdrawal' } };
    const query = admin.from('profiles').select('user_id').eq('whop_account_id', candidate).eq('whop_account_environment', 'live');
    const { data: profile, error } = await (type === 'account.deleted' ? query : query.eq('whop_live_account_confirmed', true)).maybeSingle();
    if (error) throw new Error('Professional account could not be checked');
    if (!profile) return { status: 200, body: { ignored: true, reason: 'Unknown or unconfirmed live professional account' } };
    const store = onboardingStore(admin);
    if (type === 'account.deleted') {
      if (await store.check(profile.user_id, candidate, 'delete') === null) throw new Error('Account changed during deletion');
      return { status: 200, body: { ok: true, restricted: true } };
    }
    const result = await runPayoutOnboarding({
      store, companyId, mode: 'live', userId: profile.user_id, eventAccount: candidate,
      email: '', origin: '', action: 'status', whop: path => {
        if (!payoutKey) throw new Error('Live payout checks are not configured');
        return read(path, payoutKey);
      },
    });
    if (result.http !== 200) return { status: result.http, body: result.body };
    return { status: 200, body: { ok: true } };
  }
  if (scope !== companyId || typeof data.id !== 'string' || !/^(dspt|dspa)_[A-Za-z0-9]+$/.test(data.id)) return { status: 400, body: { error: 'Invalid production dispute reference' } };
  // Unknown attribution safely freezes withdrawals rather than trusting a user ID in the event payload.
  const payment = data.payment as { id?: unknown } | undefined;
  const paymentId = payment?.id ?? data.payment_id;
  let taskId: string | null = null, workerId: string | null = null;
  if (typeof paymentId === 'string' && /^pay_[A-Za-z0-9]+$/.test(paymentId)) {
    const reference = `whop:${paymentId}`;
    const { data: task, error } = await admin.from('tasks').select('id,locked_by').eq('payment_reference', reference).eq('financial_environment', 'live').maybeSingle();
    if (error) throw new Error('Disputed funding could not be read');
    if (task) { taskId = task.id; workerId = task.locked_by; }
    else {
      const { data: hourly, error: hourlyError } = await admin.from('hourly_payments').select('task_id').eq('reference', reference).eq('financial_environment', 'live').maybeSingle();
      if (hourlyError) throw new Error('Hourly funding could not be read');
      if (hourly) {
        const { data: t, error } = await admin.from('tasks').select('id,locked_by').eq('id', hourly.task_id).eq('financial_environment', 'live').single();
        if (error || !t) throw new Error('Hourly assignment could not be checked');
        taskId = t.id; workerId = t.locked_by;
      } else {
        const { data: extra, error } = await admin.from('task_extra_charge_payments').select('task_id,worker_id').eq('payment_reference', reference).eq('financial_environment', 'live').maybeSingle();
        if (error) throw new Error('Extra funding could not be read');
        if (extra) { taskId = extra.task_id; workerId = extra.worker_id; }
      }
    }
  }
  if (!workerId && typeof paymentId === 'string' && /^pay_[A-Za-z0-9]+$/.test(paymentId) && billingKey) {
    // A Client Pro charge is company revenue, never a worker earning. Do not freeze unrelated workers.
    try {
      const original = await read(`/payments/${encodeURIComponent(paymentId)}`, billingKey);
      const metadata = original.metadata as Record<string, unknown> | undefined;
      if (original.account_id === companyId && metadata?.kind === 'pro') {
        const { error } = await admin.rpc('record_whop_company_review', { _reference: `provider:${data.id}`, _reason: 'Client Pro subscription dispute requires company financial review, not a professional withdrawal hold' });
        if (error) throw new Error('Company review could not be recorded');
        return { status: 200, body: { ok: true, company_review: true } };
      }
    } catch { /* Unverifiable attribution stays restricted until Finance explicitly reconciles it. */ }
  }
  await hold(`provider:${data.id}`, workerId, taskId, true, 'Whop dispute requires authoritative resolution and financial reconciliation');
  if (type === 'dispute_alert.created') return { status: 200, body: { ok: true, restricted: true } };
  if (!billingKey) throw new Error('Live dispute checks are not configured');
  const current = await read(`/disputes/${encodeURIComponent(data.id)}`, billingKey);
  if (current.account_id !== companyId || current.id !== data.id) return { status: 409, body: { error: 'Dispute ownership mismatch' } };
  // Lost/closed inquiries and recorded FFO decisions are never interpreted as recovered funds.
  const resolved = current.status === 'won' && typeof paymentId === 'string' && /^pay_[A-Za-z0-9]+$/.test(paymentId)
    && (current.payment as { id?: string } | undefined)?.id === paymentId;
  if (resolved) await hold(`provider:${data.id}`, workerId, taskId, false, 'Whop authoritatively confirmed that this dispute was won');
  return { status: 200, body: { ok: true, restricted: !resolved } };
}