import { describe, expect, it } from 'vitest';
import { canDispute, isPostDelivery } from './aftercare';
const now = Date.parse('2026-01-02T00:00:00Z');
const base = { status: 'approved', dispute_deadline: '2026-01-03T00:00:00Z', delivered_final_at: null };
describe('dispute window', () => {
  it('allows disputes before the deadline', () => { expect(canDispute(base, now)).toBe(true); expect(isPostDelivery(base, now)).toBe(false); });
  it('blocks disputes after the deadline', () => { expect(canDispute({ ...base, dispute_deadline: '2026-01-01T00:00:00Z' }, now)).toBe(false); });
  it('blocks disputes once marked final and opens collaboration', () => {
    const t = { ...base, delivered_final_at: '2026-01-01T12:00:00Z' };
    expect(canDispute(t, now)).toBe(false); expect(isPostDelivery(t, now)).toBe(true);
  });
});
