/** Ended assignments are closed, not pending work; active submissions remain ongoing. */
export function workerHistoryState(status: string): 'ongoing' | 'completed' | 'closed' {
  if (['approved', 'resolved'].includes(status)) return 'completed';
  if (['locked', 'submitted', 'disputed', 'agreement_pending'].includes(status)) return 'ongoing';
  return 'closed';
}