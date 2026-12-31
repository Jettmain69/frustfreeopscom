import { expect, it, vi } from 'vitest';
import { analyze, monthly, monthRange, preset, muse, type Data } from './model';
import { extract, parse, validate, csv } from './imports';
import { labels } from './Visit';
vi.mock('@/integrations/supabase/client', () => ({ supabase: {} }));
const at = '2025-02-15';
const data = {
  people: [
    { id: 'a', visitor: '1', role: 'client', joined: at },
    { id: 'b', role: 'worker', joined: at },
  ],
  visits: [
    { visitor: '1', seen: at, tags: { source: 'muse', campaign: 'test' } },
    { visitor: '1', seen: '2025-02-16', tags: { source: 'x' } },
  ],
  tasks: [{ client: 'a', posted: at, responded: true }],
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
