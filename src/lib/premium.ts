export const PREMIUM_MIN_PRICE = 700;
export const PREMIUM_SUBSCRIPTION = { amountUsd: 97, interval: 'month' } as const;
export const isPremiumPrice = (price: number) => Number.isFinite(price) && price >= PREMIUM_MIN_PRICE;
export const premiumWorkerEligible = (member: boolean, rating: number, minimum: number | null, verified: boolean) => member && verified && minimum !== null && rating >= minimum;