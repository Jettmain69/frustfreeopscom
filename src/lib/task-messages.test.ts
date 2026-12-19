import { describe, expect, it } from 'vitest';
import { taskNotificationHref, taskUnreadCount } from './task-messages';

describe('task conversation counts and destinations', () => {
  const rows = [
    { task_id: 'task-a', negotiation_id: null, unread: 2 },
    { task_id: 'task-a', negotiation_id: 'worker-a', unread: 3 },
    { task_id: 'task-a', negotiation_id: 'worker-b', unread: 1 },
    { task_id: 'task-b', negotiation_id: null, unread: 8 },
  ];
  it('shows all accessible incoming messages for the respective task only', () => {
    expect(taskUnreadCount(rows, 'task-a')).toBe(6);
    expect(taskUnreadCount(rows, 'task-b')).toBe(8);
    expect(taskUnreadCount(rows, 'task-c')).toBe(0);
  });
  it('keeps each interested worker conversation separate', () => {
    expect(taskUnreadCount(rows, 'task-a', 'worker-a')).toBe(3);
    expect(taskUnreadCount(rows, 'task-a', 'worker-b')).toBe(1);
  });
  it('opens task messages, not the task list or timeline, for message notifications', () => {
    expect(taskNotificationHref({ task_id: 'task-a', kind: 'new_message' })).toBe('/dashboard?task=task-a&panel=messages');
  });
  it('opens the exact worker request for a pre-acceptance message', () => {
    expect(taskNotificationHref({ task_id: 'task-a', kind: 'new_message', negotiation_id: 'worker-b' })).toBe('/dashboard?task=task-a&panel=messages&negotiation=worker-b');
  });
  it('keeps non-message notifications on their respective task details', () => {
    expect(taskNotificationHref({ task_id: 'task-b', kind: 'dispute_opened' })).toBe('/dashboard?task=task-b&panel=details');
  });
  it.each(['revision_requested', 'revision_responded', 'revision_decided'])('opens the respective project Messages for %s', kind => {
    expect(taskNotificationHref({ task_id: 'revision-project', kind })).toBe('/dashboard?task=revision-project&panel=messages');
  });
});