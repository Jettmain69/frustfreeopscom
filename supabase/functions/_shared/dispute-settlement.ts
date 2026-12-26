import { moneyAmount } from './whop-refunds.ts';
import { paymentClearanceError, platformBalanceError, type WhopAccount } from './whop-clearance.ts';
export type SettlementQuote = { task_id: string; title: string; task_status: string; resolution_id: string | null; worker_id: string | null; payment_reference: string; funded: number; worker_gross: number; worker_net: number; worker_fee: number; previous_gross: number; previous_net: number; credit_delta: number; client_refund: number; previous_refunds: number; refund_delta: number; withdrawn_or_reserved: number; wallet: number; money_enabled: boolean };
/** Never infer funding from a wallet, a decision, or a pending provider balance. */
export function settlementEvidenceError(q: SettlementQuote, payment: Record<string, unknown>, refunds: Record<string, unknown>[], account: WhopAccount, company: string, liability: number): string | null {
  if (!q.resolution_id || !q.worker_id || q.task_status !== 'resolved') return 'Record the internal dispute decision first.';
  const clearance = paymentClearanceError(payment, company); if (clearance) return clearance;
  if (q.payment_reference !== `whop:${payment.id}` || moneyAmount(payment.total) !== Number(q.funded)) return 'Original funding amount or reference does not match the project.';
  if (refunds.some(r => r.payment_id !== payment.id || r.status !== 'succeeded')) return 'Pending or uncertain provider refunds require reconciliation.';
  const amounts = refunds.map(r => moneyAmount(r.amount));
  if (amounts.some(a => a === null)) return 'Provider refund amounts cannot be verified.';
  const refunded = Math.round(amounts.reduce<number>((sum,a) => sum + a!, 0)*100)/100;
  if (refunded !== Number(q.previous_refunds) || moneyAmount(payment.refunded_amount) !== refunded) return 'Provider and internal completed refunds do not match.';
  if (Number(q.credit_delta) < 0 || (Number(q.previous_gross)>0 && Number(q.previous_gross)!==Number(q.worker_gross))) return 'Previously released earnings exceed or differ from this award; recovery review is required.';
  if (Number(q.refund_delta)<0 || Number(q.worker_gross)+Number(q.client_refund)>Number(q.funded)-refunded+Number(q.previous_refunds)) return 'Allocation exceeds eligible funding.';
  if (Number(q.refund_delta)>0 && payment.refundable !== true) return 'Whop has not made the original payment refundable.';
  const needed=Number(liability)+Number(q.credit_delta)+Number(q.refund_delta);
  if (!Number.isFinite(needed) || needed<0) return 'Financial liabilities cannot be verified.';
  return platformBalanceError(account,company,needed);
}
