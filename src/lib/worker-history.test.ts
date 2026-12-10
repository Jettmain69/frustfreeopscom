import { describe, expect, it } from 'vitest';
import { workerHistoryState } from './worker-history';

describe('worker task history outcomes', () => {
  it('closes incomplete released assignments even if the project is reopened', () => {
    expect(workerHistoryState('released')).toBe('closed');
    expect(workerHistoryState('open')).toBe('closed');
  });
  it('closes cancelled and taken-down projects', () => {
    expect(workerHistoryState('cancelled')).toBe('closed');
    expect(workerHistoryState('taken_down')).toBe('closed');
  });
  it('keeps work awaiting client approval ongoing', () => {
    expect(workerHistoryState('locked')).toBe('ongoing');
    expect(workerHistoryState('submitted')).toBe('ongoing');
    expect(workerHistoryState('disputed')).toBe('ongoing');
  });
  it('marks approved and settled work completed', () => {
    expect(workerHistoryState('approved')).toBe('completed');
    expect(workerHistoryState('resolved')).toBe('completed');
  });
});