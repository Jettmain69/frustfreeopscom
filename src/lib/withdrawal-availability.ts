export type WithdrawalAvailability = { state: 'ready' | 'settling' | 'blocked'; message: string | null; available_at: string | null };

export function withdrawalDateMessage(availableAt: string | null | undefined): string | null {
  if (!availableAt || !Number.isFinite(Date.parse(availableAt))) return null;
  const date = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZoneName: 'short' }).format(new Date(availableAt));
  return `Expected withdrawal availability: ${date}. Whop is still settling your funding payments. Try withdrawing after this time; any holds, bank limits and payout checks still apply.`;
}