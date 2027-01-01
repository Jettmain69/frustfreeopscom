import { expect, it } from 'vitest';
import { banReasonError, csvCell, usersCsv } from './admin-users';

it('requires a real reason before an account can be banned', () => {
  expect(banReasonError('')).toBeTruthy();
  expect(banReasonError('   spam ')).toBeTruthy();
  expect(banReasonError('Repeated off-platform payment requests')).toBeNull();
  expect(banReasonError('x'.repeat(1001))).toBeTruthy();
});

it('exports original and current account fields with quoted Unicode and timestamps', () => {
  const csv = usersCsv([{ user_id: '1', name: 'Zoë, "Z"', email: 'zoe@example.com', role: 'worker', main_role: 'client', team_role: 'verifier', verification_status: 'verified', rating_avg: 4.7, created_at: '2026-11-28T18:00:00Z' }]);
  expect(csv).toContain('"Zoë, ""Z""","zoe@example.com","Professional","verifier","verified","4.7","2026-11-28T18:00:00Z"');
  expect(csv).toContain('2026-11-28T18:00:00Z","Client"');
  expect(csv.split('\r\n')[0].split(',')).toHaveLength(12);
});
it('neutralizes spreadsheet formulas in account data', () => {
  for (const value of ['=HYPERLINK("bad")', '+123', '-1', '@SUM(1)', '  =1', '\t=1']) {
    expect(csvCell(value).startsWith('"\'')).toBe(true);
  }
  expect(csvCell('Normal name')).toBe('"Normal name"');
});
