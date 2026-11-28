import { describe, expect, it } from 'vitest';
import { isQualifiedWorker } from './qualification';
describe('worker stage', () => {
  it('only qualified workers may express interest', () => {
    expect(isQualifiedWorker('qualified')).toBe(true);
    expect(isQualifiedWorker('pending_qualification')).toBe(false);
    expect(isQualifiedWorker(undefined)).toBe(false);
  });
});
