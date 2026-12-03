import { describe, expect, it } from 'vitest';
import { disputeRaisedByLabel, workerCanDispute, workerDisputeReasonError } from './disputes';
import { ratingSummaryText } from './ratings';

describe('worker dispute rules', () => {
  it('allows a worker dispute only while the task is in progress or awaiting review', () => {
    expect(['locked', 'submitted'].every(workerCanDispute)).toBe(true);
    expect(['open', 'approved', 'disputed', 'resolved', 'cancelled'].some(workerCanDispute)).toBe(false);
  });
  it('requires a written reason', () => {
    expect(workerDisputeReasonError('   ')).toMatch(/at least 10/);
    expect(workerDisputeReasonError('too short')).toMatch(/at least 10/);
    expect(workerDisputeReasonError('The client stopped replying')).toBeNull();
    expect(workerDisputeReasonError('x'.repeat(2001))).toMatch(/2000/);
  });
  it('names who raised the dispute', () => {
    expect(disputeRaisedByLabel({ dispute_raised_by: 'w', locked_by: 'w' })).toBe('Worker’s dispute reason');
    expect(disputeRaisedByLabel({ dispute_raised_by: 'c', locked_by: 'w' })).toBe('Client’s dispute reason');
    expect(disputeRaisedByLabel({ dispute_raised_by: null, locked_by: 'w' })).toBe('Client’s dispute reason');
  });
});

describe('approval confirmation rating', () => {
  it('says how many ratings the figure is based on', () => {
    expect(ratingSummaryText(0)).toBe('Not rated yet');
    expect(ratingSummaryText(1)).toBe('Based on 1 rating');
    expect(ratingSummaryText(4)).toBe('Based on 4 ratings');
  });
});
