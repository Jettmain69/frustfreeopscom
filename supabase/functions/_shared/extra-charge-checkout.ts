export type ExtraPayment = { charge_id: string; task_id: string; client_id: string; title: string; total_amount: number | string; checkout_origin: string };

export function extraChargeCheckout(payment: ExtraPayment, companyId: string) {
  const params = new URLSearchParams({ task: payment.task_id, panel: 'messages', extra_charge: payment.charge_id });
  return {
    account_id: companyId, mode: 'payment',
    variant: { account_id: companyId, currency: 'usd', initial_price: Number(payment.total_amount), billing_type: 'one_time', title: 'Project extra charge', force_create_new_plan: true },
    metadata: { kind: 'extra_charge', charge_id: payment.charge_id, task_id: payment.task_id, user_id: payment.client_id },
    redirect_url: `${payment.checkout_origin}/dashboard?${params}`,
  };
}