import { describe, expect, it, vi } from 'vitest';
vi.mock('@/integrations/supabase/client', () => ({ supabase: { rpc: vi.fn() } }));
import { addressError, billingError, mobileNumber, nameError, passwordError, settingsSectionFor, visibleNotificationGroups, NOTIFICATION_GROUPS } from './account-settings';
import { workerProfileCompletion } from './worker-profile';
import { occurrenceDeadline, recurrenceLabel } from './client-tools';

describe('Worker professional completion (four equal fields)', () => {
  it('starts at zero, counts each saved field at 25%, and a saved zero years counts', () => {
    expect(workerProfileCompletion(null).percent).toBe(0);
    expect(workerProfileCompletion({ years_experience: 0 }).percent).toBe(25);
    expect(workerProfileCompletion({ bio: 'I create thoughtful websites for small businesses.' }).percent).toBe(25);
    expect(workerProfileCompletion({ skills: ['Web design'] }).percent).toBe(25);
    expect(workerProfileCompletion({ portfolio_url: 'https://github.com/asha' }).percent).toBe(25);
    expect(workerProfileCompletion({ years_experience: 0, bio: 'I create thoughtful websites for small businesses.', skills: ['Web design'], portfolio_url: 'https://github.com/asha' }).percent).toBe(100);
  });
  it('does not count placeholders, missing experience or invalid portfolio links', () => {
    expect(workerProfileCompletion({ bio: 'Lorem ipsum dolor sit amet', skills: ['N/A', 'test'], years_experience: null, portfolio_url: 'https://example.com' }).percent).toBe(0);
    for (const url of ['', 'https://', 'javascript:alert(1)', 'file:///tmp/my-work', 'not a url', 'https://localhost']) expect(workerProfileCompletion({ portfolio_url: url }).percent).toBe(0);
    expect(workerProfileCompletion({ years_experience: -1 }).percent).toBe(0);
    expect(workerProfileCompletion({ years_experience: 1.5 }).percent).toBe(0);
  });
  it('points to the next incomplete professional field, never a payment or identity field', () => {
    expect(workerProfileCompletion({ years_experience: 0 }).next?.fieldId).toBe('pp-bio');
    expect(workerProfileCompletion({ bio: 'I create thoughtful websites for small businesses.', skills: ['Design'], years_experience: 0 }).next?.fieldId).toBe('pp-url');
  });
});
describe('Settings validation and navigation', () => {
  it('requires both names and rejects blank or numeric-only names', () => {
    expect(nameError('Asha','Rao')).toBe(''); expect(nameError('','Rao')).not.toBe(''); expect(nameError('123','Rao')).not.toBe(''); expect(nameError('Asha',' ')).not.toBe('');
  });
  it('requires a new strong password', () => { expect(passwordError('short')).not.toBe(''); expect(passwordError('alllowercase')).not.toBe(''); expect(passwordError('Work2026!')).toBe(''); });
  it('validates genuine international telephone numbers', () => { expect(mobileNumber('US','2025550123').e164).toBe('+12025550123'); expect(mobileNumber('IN','123').error).not.toBe(''); });
  it('requires private address and billing fields without counting them in profile completion', () => {
    expect(addressError({ kind:'business', line1:'23 Hill Street', city:'Bristol', country:'GB' })).toBe('');
    expect(addressError({ kind:'business', line1:'', city:'Bristol', country:'GB' })).not.toBe('');
    expect(billingError({ billing_name:'Asha', company_name:'', tax_id_type:'vat', tax_id:'' })).not.toBe('');
    expect(billingError({ billing_name:'Asha', company_name:'', tax_id_type:'vat', tax_id:'GB123456789' })).toBe('');
  });
  it('keeps legacy Settings links and separate mobile category navigation', () => {
    expect(settingsSectionFor(null,'#plan')).toBe('billing'); expect(settingsSectionFor(null,'#client-profile')).toBe('personal'); expect(settingsSectionFor(null,'#founding-membership')).toBe('account'); expect(settingsSectionFor('security','')).toBe('security'); expect(settingsSectionFor(null,'')).toBeNull();
  });
  it('shows role-relevant notification choices and keeps every saved topic key unique', () => {
    expect(visibleNotificationGroups(['worker']).flatMap(g=>g.items).some(i=>i.key==='withdrawals_completed')).toBe(true);
    expect(visibleNotificationGroups(['client']).flatMap(g=>g.items).some(i=>i.key==='withdrawals_completed')).toBe(false);
    const keys=NOTIFICATION_GROUPS.flatMap(g=>g.items.map(i=>i.key)); expect(new Set(keys).size).toBe(keys.length);
  });
});
describe('Recurring occurrence review', () => {
  it('uses the occurrence deadline rather than a series end date', () => { const local = occurrenceDeadline('2027-01-01T09:00:00Z','2027-01-08T09:00:00Z', new Date('2027-01-01T08:00:00Z'));
    expect(local).toMatch(/^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}$/);
    expect(new Date(local).toISOString()).toBe('2027-01-08T09:00:00.000Z'); });
  it('gives a late posting the same working duration and never a past deadline', () => { const local = occurrenceDeadline('2027-01-01T09:00:00Z','2027-01-08T09:00:00Z', new Date('2027-01-09T09:00:00Z'));
    expect(local).toMatch(/^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}$/);
    expect(new Date(local).toISOString()).toBe('2027-01-16T09:00:00.000Z'); });
  it('describes daily, weekly, monthly and custom frequencies', () => { expect(recurrenceLabel('weekly',1)).toBe('Weekly'); expect(recurrenceLabel('custom',3)).toBe('Every 3 days'); });
});
