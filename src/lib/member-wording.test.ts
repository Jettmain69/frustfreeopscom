import { describe, expect, it } from 'vitest';
import { memberRoleLabel, professionalWording } from './member-wording';
import { ROLE_LABEL, joinCta, previewCode } from './founding';
import { emailFor } from '../../supabase/functions/send-notification-email/message';

describe('Professional role presentation', () => {
  it('labels the existing worker role without changing signup or permanent numbers', () => {
    expect(memberRoleLabel('worker')).toBe('Professional');
    expect(memberRoleLabel('client')).toBe('Client');
    expect(memberRoleLabel(null, 'Needs review')).toBe('Needs review');
    expect(joinCta('worker')).toEqual({ label: 'Join as a Professional', to: '/auth?mode=signup&role=worker' });
    expect(ROLE_LABEL.worker).toBe('PROFESSIONAL');
    expect(previewCode('worker')).toBe('FFO-F-XXXX');
  });

  it('renames system prose with plural and capitalisation preserved', () => {
    expect(professionalWording('Worker selected. Other workers and Freelancers can apply. FREELANCER')).toBe('Professional selected. Other professionals and Professionals can apply. PROFESSIONAL');
    expect(professionalWording("The worker's earnings and workers' fees")).toBe("The professional's earnings and professionals' fees");
    expect(professionalWording('worker_id worker_notifications coworkers')).toBe('worker_id worker_notifications coworkers');
  });

  it('uses Professional in notification emails while leaving the task title and saved row unchanged', () => {
    const row = { id: 'notice', worker_id: 'member', title: 'Worker research project', body: 'A worker is interested.', kind: 'worker_interested', created_at: '2027-01-01T00:00:00Z' };
    const result = emailFor('task', row);
    expect(result?.data.title).toBe('Worker research project');
    expect(result?.data.message).toBe('A professional is interested.');
    expect(result?.userId).toBe('member');
    expect(row.body).toBe('A worker is interested.');
  });
});