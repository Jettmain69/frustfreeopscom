import { expect, it, vi } from 'vitest';
import { channel, analyze, monthly, monthRange, preset, muse, type Data } from './model';
import { extract, parse, validate, csv } from './imports';
import { labels } from './Visit';
vi.mock('@/integrations/supabase/client', () => ({ supabase: {} }));
const at = '2025-02-15';
const data = {
  people: [
    { id: 'a', visitor: '1', role: 'client', joined: at },
    { id: 'b', role: 'worker', joined: at },
  ],
  traffic: [['1', 'muse', 'test', [at, '2025-02-16'], 1]],
  taskSummary: { daily: [[at, 1, 0, 0, 0]], clients: [['a', at, [at], 1]], open: [] },
  qualifications: [],
  billing: [{ event: 'start', member: 'a', occurred: at, cents: 1200, monthly_cents: 1200, promo: false }],
  cutoff: '2025-03-01',
  quotes: [],
  logins: [],
  hires: [],
  history: [],
  entries: [],
  refunds: [],
} as unknown as Data;
it('handles leap months, UTC boundaries, and inclusive rolling dates', () => {
  expect(preset('Last 7 days', '2025-01-01')).toEqual(['2024-12-26', '2025-01-01']);
  expect(monthRange('2024-03', -1)).toEqual(['2024-02-01', '2024-02-29']);
});
it('accepts short UTM labels only, without referrer paths', () => {
  expect(
    labels('?utm_source=X&utm_campaign=hello&utm_medium=post&utm_term=word&utm_content=reel', ''),
  ).toEqual({ source: 'x', campaign: 'hello', medium: 'post', term: 'word', content: 'reel' });
  expect(channel('__proto__')).toBe('Other');
  expect(channel('constructor')).toBe('Other');
  expect(labels('?utm_source=x@example.test', 'https://www.linkedin.com/path')).toEqual({
    source: 'linkedin',
  });
});
it('deduplicates browsers and credits only linked first touch', () => {
  const a = analyze(data, monthRange('2025-02'));
  expect(a.channels.find((c) => c.Source === 'Muse')).toMatchObject({
    Visitors: 1,
    Registrations: 1,
    Pro: 1,
    Rate: '100.0%',
  });
  expect(a.channels.find((c) => c.Source === 'Unattributed').Registrations).toBe(1);
  expect(a.groups.Revenue['MRR USD']).toBe('12.00');
  expect(analyze({ ...data, cutoff: null }, monthRange('2025-02')).groups.Revenue['MRR USD']).toBe('—');
});
it('compares only like content and produces a monthly report', () => {
  const r = {
    Month: '2025-02',
    Content: 'A',
    Platform: 'Muse',
    Campaign: 'test',
    Impressions: '100',
    Engagement: '5',
  };
  const items = muse(
    [r, { ...r, Month: '2025-01', Engagement: '3' }, { ...r, Platform: 'X', Engagement: '10' }],
    r.Month,
    analyze(data, monthRange(r.Month)),
  );
  expect(items[0]).toMatchObject({ 'Prior engagement': '3.0%', Performance: '—', 'Site registrations': 1 });
  expect(monthly(data, r.Month)).toContain('Gross USD   12.00 / 0.00');
});
it('imports CSV, rejects invalid counts, periods, unsupported data and escaped formula exports', async () => {
  expect(await parse(new TextEncoder().encode('Month,Views\n2025-01,43'), 'csv')).toMatchObject({
    Views: '43',
  });
  expect(() => extract([['Views', '-1']])).toThrow();
  expect(() =>
    extract([
      ['Views', '2'],
      ['Month', '2025-13'],
    ]),
  ).toThrow();
  expect(() => validate(new Uint8Array([1, 2]), 'xlsx')).toThrow();
  expect(() => validate(new Uint8Array([1, 2]), 'pdf')).toThrow();
  expect(csv([['=1+1']])).toContain("'=1+1");
});
import { validateBatch } from '../../scripts/growth-billing.mjs';
it('rejects historical or ambiguous provider evidence', () => {
  const event = {
    event: 'start',
    occurred: '2025-01-01T00:00:00Z',
    member: '11111111-1111-4111-8111-111111111111',
    reference: 'fixture',
    cents: 100,
    monthly_cents: 100,
    environment: 'live',
    archived: false,
    promo: false,
  };
  const batch = {
    currency: 'USD',
    completeFromInception: true,
    cutoff: '2025-02-01T00:00:00Z',
    events: [event],
  };
  expect(validateBatch(batch).events).toHaveLength(1);
  for (const change of [{ environment: 'sandbox' }, { archived: true }, { event: 'renew' }, { cents: 0 }]) {
    expect(() => validateBatch({ ...batch, events: [{ ...event, ...change }] })).toThrow();
  }
});

import { adminSectionAllowed } from '../lib/team-access';
it('limits growth navigation to directory-capable team roles', () => {
  for (const role of ['super_admin', 'admin'] as const)
    expect(adminSectionAllowed(role, 'growth')).toBe(true);
  for (const role of ['finance', 'moderator', 'support', 'verifier', null] as const)
    expect(adminSectionAllowed(role, 'growth')).toBe(false);
});
const customer = '11111111-1111-4111-8111-111111111111';
const other = '22222222-2222-4222-8222-222222222222';
const start = {
  member: customer,
  occurred: '2025-01-01T00:00:00Z',
  reference: 'a',
  event: 'start',
  environment: 'live',
  archived: false,
  cents: 500,
  monthly_cents: 500,
  promo: true,
};
const feb = { ...start, occurred: '2025-02-01T00:00:00Z', reference: 'b' };
const ledger = {
  completeFromInception: true,
  cutoff: '2025-03-01T00:00:00Z',
  currency: 'USD',
  events: [start],
};
it.each([
  { ...ledger, currency: 'EUR' },
  { ...ledger, completeFromInception: false },
  { ...ledger, events: [] },
  { ...ledger, events: [start, { ...feb, event: 'renew', reference: 'a' }] },
  { ...ledger, events: [start, feb] },
  { ...ledger, events: [{ ...feb, event: 'cancel' }] },
  { ...ledger, events: [{ ...feb, event: 'refund' }] },
  { ...ledger, events: [start, { ...feb, event: 'refund', cents: 501 }] },
  { ...ledger, events: [start, { ...start, reference: 'c', event: 'cancel' }] },
  { ...ledger, events: [{ ...start, monthly_cents: 0 }] },
  { ...ledger, events: [{ ...start, occurred: '2025-04-01T00:00:00Z' }] },
])('rejects inconsistent financial evidence %#', (batch) => expect(() => validateBatch(batch)).toThrow());
it('uses effective paid prices and member-level opening balance for churn', () => {
  const batch = validateBatch({
    ...ledger,
    events: [
      { ...feb, event: 'renew', promo: false, cents: 1200, monthly_cents: 1200 },
      { ...feb, member: other, reference: 'end', event: 'cancel', cents: 0, monthly_cents: 0 },
      { ...start, member: other, reference: 'second' },
      start,
      { ...feb, event: 'fail', reference: 'fail', cents: 0 },
      { ...feb, event: 'refund', reference: 'partial', cents: 200 },
    ],
  });
  const d = { ...data, billing: batch.events, cutoff: batch.cutoff };
  const jan = analyze(d, monthRange('2025-01')),
    f = analyze(d, monthRange('2025-02'));
  expect(jan.groups.Revenue).toMatchObject({ Promotional: 2, 'MRR USD': '10.00' });
  expect(f.groups.Revenue).toMatchObject({
    Standard: 1,
    Promotional: 0,
    Cancellations: 1,
    Failures: 1,
    'Pro refunds': 1,
    'MRR USD': '12.00',
    'Gross USD': '12.00',
    'Active Pro': 1,
  });
  expect(f.groups.Retention).toMatchObject({ Renewals: 1, Churn: '50.0%' });
});
it('counts grouped browsers once in a custom window without losing repeat-day visits', () => {
  const a = analyze(
    {
      ...data,
      traffic: [...data.traffic, [null, 'x', 'a', [at, '2025-02-16'], 100]],
      taskSummary: { ...data.taskSummary, clients: [['a', at, [at], 2]] },
    },
    [at, '2025-02-16'],
  );
  expect(a.groups.Acquisition).toMatchObject({ 'Visitor-days': 202, 'Unique browsers': 101 });
  expect(a.groups.Retention['Repeat posters']).toBe(1);
  expect(a.channels.find((c) => c.Source === 'X')).toMatchObject({ Registrations: 0, Visitors: 100 });
});

import { generateKeyPairSync, sign } from 'node:crypto';
import { reportingTarget, reconciledBatch } from '../../scripts/growth-billing.mjs';

it('requires independent reconciliation bound to exact evidence and project', () => {
  const { privateKey, publicKey } = generateKeyPairSync('ed25519');
  const pem = publicKey.export({ type: 'spki', format: 'pem' });
  const bytes = Buffer.from(JSON.stringify(ledger));
  const project = 'a'.repeat(20);
  const signature = sign(null, Buffer.concat([Buffer.from('growth-v1/' + project + '\n'), bytes]), privateKey);
  expect(reconciledBatch(bytes, signature, pem, project).events).toHaveLength(1);
  expect(() => reconciledBatch(Buffer.from('{}'), signature, pem, project)).toThrow();
  expect(() => reconciledBatch(bytes, signature, pem, 'b'.repeat(20))).toThrow();
  const target = 'postgres://operator:fixture@db.' + project + '.supabase.co/postgres';
  expect(reportingTarget(target, project).host).toBe('db.' + project + '.supabase.co');
  for (const url of [target + '?sslmode=disable', target.replace(project, 'b'.repeat(20)),
    target.replace('.co/', '.co.invalid/'), target.replace('/postgres', ':6432/postgres')])
    expect(() => reportingTarget(url, project)).toThrow();
});

it('withholds partial-day, current and future billing periods', () => {
  const today = new Date().toISOString().slice(0, 10);
  for (const end of [today, '2099-01-01', '2025-02-28']) {
    const partial = analyze({ ...data, cutoff: end + 'T23:59:59Z' }, ['2025-02-01', end]);
    expect(partial.covered).toBe(false);
    expect(partial.groups.Revenue['MRR USD']).toBe('—');
  }
});
