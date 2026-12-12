import { describe, expect, it } from 'vitest';
import { canMessageNegotiation, canDecideNegotiation, canExpressInterest, negotiationTaskState, showNegotiationActions, type Negotiation } from './negotiations';

const n: Negotiation = { id: 'n', task_id: 't', worker_id: 'worker', client_id: 'client', status: 'active', started_at: '2026-11-28T16:00:00Z', title: 'Task', description: 'Scope', deadline: null, price: 20, task_status: 'open', locked_by: null, worker_name: 'Worker' };
describe('task interest rules', () => {
  it('hides worker actions on completed projects while preserving ongoing and client actions', () => {
    for (const task_status of ['approved', 'resolved']) {
      const completed: Negotiation = { ...n, status: 'accepted', locked_by: 'worker', task_status };
      expect(showNegotiationActions(completed, false)).toBe(false);
      expect(showNegotiationActions(completed, true)).toBe(true);
    }
    expect(showNegotiationActions({ ...n, status: 'accepted', locked_by: 'worker', task_status: 'locked' }, false)).toBe(true);
    expect(showNegotiationActions({ ...n, status: 'closed' }, false)).toBe(false);
  });
  it('keeps accepted assigned work ongoing through submission', () => {
    for (const task_status of ['locked', 'submitted', 'disputed']) {
      expect(negotiationTaskState({ ...n, status: 'accepted', locked_by: 'worker', task_status })).toBe('ongoing');
    }
  });
  it('classifies approved and settled assigned work as completed', () => {
    for (const task_status of ['approved', 'resolved']) {
      expect(negotiationTaskState({ ...n, status: 'accepted', locked_by: 'worker', task_status })).toBe('completed');
    }
  });
  it('keeps another worker’s selection closed even when the project is complete', () => {
    expect(negotiationTaskState({ ...n, status: 'closed', locked_by: 'other', task_status: 'approved' })).toBe('closed');
  });
  it('does not present an old acceptance as ongoing after assignment ends', () => {
    expect(negotiationTaskState({ ...n, status: 'accepted', locked_by: null })).toBe('closed');
  });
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
    expect(canExpressInterest(true, false)).toBe(false);
    expect(canExpressInterest(false, false)).toBe(true);
    expect(canExpressInterest(false, true)).toBe(false);
  });
});
