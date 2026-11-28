import { describe, expect, it } from 'vitest';
import { NEGOTIATION_WINDOW_MS, negotiationRemaining, canMessageNegotiation, canDecideNegotiation, canExpressInterest, type Negotiation } from './negotiations';

const start = Date.parse('2026-11-28T16:00:00Z');
const n: Negotiation = { id: 'n', task_id: 't', worker_id: 'worker', client_id: 'client', status: 'active', started_at: new Date(start).toISOString(), expires_at: '2026-11-28T16:05:00Z', title: 'Task', description: 'Scope', deadline: null, price: 20, task_status: 'open', locked_by: null, worker_name: 'Worker' };
describe('task negotiation rules', () => {
  it('provides exactly a five-minute window', () => {
    expect(NEGOTIATION_WINDOW_MS).toBe(300000);
    expect(negotiationRemaining(n.expires_at, start)).toBe(300000);
    expect(negotiationRemaining(n.expires_at, start + 300001)).toBe(0);
  });
  it('allows both participants to message until the window ends', () => {
    for (const id of ['client', 'worker']) {
      expect(canMessageNegotiation(n, id, start + 299999)).toBe(true);
      expect(canMessageNegotiation(n, id, start + 300000)).toBe(false);
    }
    expect(canMessageNegotiation(n, 'other', start)).toBe(false);
  });
  it('allows only the client to accept or decline, early or after the timer', () => {
    expect(canDecideNegotiation(n, 'client')).toBe(true);
    expect(canDecideNegotiation(n, 'worker')).toBe(false);
    expect(canDecideNegotiation({ ...n, status: 'declined' }, 'client')).toBe(false);
  });
  it('keeps accepted chat open only for current task participants', () => {
    const accepted: Negotiation = { ...n, status: 'accepted', task_status: 'locked', locked_by: 'worker' };
    expect(canMessageNegotiation(accepted, 'worker', start + 500000)).toBe(true);
    expect(canMessageNegotiation({ ...accepted, locked_by: 'other' }, 'worker')).toBe(false);
    expect(canMessageNegotiation({ ...accepted, task_status: 'resolved' }, 'worker')).toBe(false);
  });
  it('closes declined threads', () => expect(canMessageNegotiation({ ...n, status: 'declined' }, 'client', start)).toBe(false));
  it('allows only one negotiation and reopens interest for a different worker after decline', () => {
    expect(canExpressInterest('active', false)).toBe(false);
    expect(canExpressInterest(null, false)).toBe(true);
    expect(canExpressInterest(null, true)).toBe(false);
  });
});