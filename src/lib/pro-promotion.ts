export const PRO_PROMOTION = {
  code: 'BETA49',
  amountUsd: 49,
  discountedMonths: 3,
  renewalAmountUsd: 97,
  startsAt: '2026-12-02T10:19:12Z',
  endsAt: '2027-01-01T10:19:12Z',
} as const;

export function isProPromotionActive(now = Date.now()): boolean {
  return now >= Date.parse(PRO_PROMOTION.startsAt) && now < Date.parse(PRO_PROMOTION.endsAt);
}