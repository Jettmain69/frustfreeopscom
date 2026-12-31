import { withdrawalDateMessage, type WithdrawalAvailability } from '@/lib/withdrawal-availability';

export function WithdrawalAvailabilityNotice({ data, loading, error }: { data?: WithdrawalAvailability; loading: boolean; error?: string }) {
  const message = withdrawalDateMessage(data?.available_at) ?? data?.message;
  return <div className="mt-4 rounded-lg border border-border bg-card p-4 text-sm" role="status" aria-live="polite">
    <p className="font-medium">Withdrawal availability</p>
    <p className="mt-2 leading-relaxed text-muted-foreground">{loading ? 'Checking when your funds can be withdrawn…' : error ?? message ?? (data?.state === 'ready' ? 'Your funding payments have settled. You can request a withdrawal, subject to bank limits and final payout checks.' : 'Withdrawal availability could not be confirmed. Refresh to try again.')}</p>
  </div>;
}