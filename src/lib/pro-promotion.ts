export const PRO_PROMOTION = {
  code: 'FFO49',
  amountUsd: 49,
  discountedMonths: 3,
  renewalAmountUsd: 97,
  startsAt: '2026-12-02T10:19:12Z',
  endsAt: '2027-02-28T18:30:00Z',
  expiryLabel: '28 February 2027 at 23:59 IST',
} as const;

export function isProPromotionActive(now = Date.now()): boolean {
  return now >= Date.parse(PRO_PROMOTION.startsAt) && now < Date.parse(PRO_PROMOTION.endsAt);
}