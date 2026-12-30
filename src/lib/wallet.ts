import { z } from 'zod';

export const PAYOUT_PREFERENCES = [
  { value: 'instant', label: 'Instant (small fee applies)' },
  { value: 'weekly', label: 'Weekly' },
  { value: 'monthly', label: 'Monthly' },
] as const;
export const MIN_WITHDRAWAL = 5;
export const withdrawalSchema = (balance: number) => z.string().trim().regex(/^\d+(\.\d{1,2})?$/, 'Enter a USD amount with up to two decimals.').transform(Number).refine(n => n >= MIN_WITHDRAWAL, `The minimum withdrawal is $${MIN_WITHDRAWAL.toFixed(2)}.`).refine(n => n <= balance, 'Amount exceeds your available balance.');
export const payoutLabel = (value: string) => PAYOUT_PREFERENCES.find(p => p.value === value)?.label ?? value;

// Preview only; the approval trigger uses the authoritative database fee function.
export const marketplaceFee = (price: number) => {
 if (!Number.isFinite(price) || price <= 0) return 0;
 const rate = price < 20 ? 0.10 : price < 100 ? 0.08 : price < 500 ? 0.06 : 0.05;
 const fee = Math.round((price * rate + Number.EPSILON) * 100) / 100;
 return price < 20 ? Math.max(1, fee) : fee;
};
