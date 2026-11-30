import { describe, it, expect } from 'vitest';
import { allocationFor, TASK_STATUSES } from './disputes';
describe('dispute allocation rules', () => {
  it('releases the full task price to the worker', () => expect(allocationFor(50, 'release', '', '')).toEqual({ worker: 50, client: 0 }));
  it('refunds the full task price to the client', () => expect(allocationFor(50, 'refund', '', '')).toEqual({ worker: 0, client: 50 }));
  it('accepts custom amounts that total the fixed price', () => expect(allocationFor(50, 'split', '32.25', '17.75')).toEqual({ worker: 32.25, client: 17.75 }));
  it('rejects totals that do not equal the fixed price', () => expect(allocationFor(50, 'split', '30', '10')).toBeNull());
  it('rejects negative allocations', () => expect(allocationFor(50, 'split', '-10', '60')).toBeNull());
  it('rejects fractions of a cent', () => expect(allocationFor(50, 'split', '30.001', '19.999')).toBeNull());
  it('handles decimal cents exactly', () => expect(allocationFor(0.3, 'split', '0.1', '0.2')).toEqual({ worker: 0.1, client: 0.2 }));
  it('keeps every requested task outcome in the audit filter', () => expect(TASK_STATUSES).toEqual(['pending_price_review','payment_due','needs_client_revision','declined','taken_down','scheduling_open','open','agreement_pending','locked','submitted','approved','disputed','resolved','cancelled']));
});
