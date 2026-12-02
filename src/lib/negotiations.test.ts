import { describe, expect, it } from 'vitest';
import { acceptNeedsPayment, canMessageNegotiation, canDecideNegotiation, canExpressInterest, type Negotiation } from './negotiations';

const n: Negotiation = { id: 'n', task_id: 't', worker_id: 'worker', client_id: 'client', status: 'active', started_at: '2026-11-28T16:00:00Z', title: 'Task', description: 'Scope', deadline: null, price: 20, task_status: 'open', locked_by: null, worker_name: 'Worker' };
describe('task interest rules', () => {
  it('has no time limit on a pending interest request', () => {
    for (const id of ['client', 'worker']) expect(canMessageNegotiation(n, id)).toBe(true);
    expect(canMessageNegotiation(n, 'other')).toBe(false);
  });
  it('lets only the client accept or decline', () => {
    expect(canDecideNegotiation(n, 'client')).toBe(true);
    expect(canDecideNegotiation(n, 'worker')).toBe(false);
    expect(canDecideNegotiation({ ...n, status: 'declined' }, 'client')).toBe(false);
    expect(canDecideNegotiation({ ...n, status: 'accepted', task_status: 'locked' }, 'client')).toBe(false);
  });
  it('keeps chat open for the assigned worker once locked', () => {
    const accepted: Negotiation = { ...n, status: 'accepted', task_status: 'locked', locked_by: 'worker' };
    expect(canMessageNegotiation(accepted, 'worker')).toBe(true);
    expect(canMessageNegotiation({ ...accepted, locked_by: 'other' }, 'worker')).toBe(false);
    expect(canMessageNegotiation({ ...accepted, task_status: 'resolved' }, 'worker')).toBe(false);
  });
  it('closes declined threads', () => expect(canMessageNegotiation({ ...n, status: 'declined' }, 'client')).toBe(false));
  it('allows one pending request per task and blocks a declined worker', () => {
    expect(canExpressInterest('active', false)).toBe(false);
    expect(canExpressInterest(null, false)).toBe(true);
    expect(canExpressInterest(null, true)).toBe(false);
  });
  it('sends the client to pay before an unpaid task is assigned, and assigns directly once paid', () => {
    expect(acceptNeedsPayment({ paid: false })).toBe(true);
    expect(acceptNeedsPayment({ paid: true })).toBe(false);
  });
});
