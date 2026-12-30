import { PGlite } from '@electric-sql/pglite';
import { readdirSync, readFileSync } from 'node:fs';
import { afterAll, beforeAll, beforeEach, expect, it } from 'vitest';

// Runs the newest released payout-check rule in isolation, never against production records.
let db: PGlite;
const worker = '11111111-1111-4111-8111-111111111111';
beforeAll(async () => {
  db = new PGlite();
  await db.exec(`CREATE TABLE profiles(user_id uuid PRIMARY KEY, country text DEFAULT 'IN', state text,
    whop_account_id text, whop_account_environment text DEFAULT 'sandbox', whop_live_account_confirmed boolean DEFAULT false,
    whop_verification_status text DEFAULT 'approved', identity_verification_status text DEFAULT 'verified', whop_verified_at timestamptz,
    payout_method_saved_at timestamptz, payout_method_status text, payout_account_state text DEFAULT 'unknown',
    payout_check_started_at timestamptz, payout_check_version bigint DEFAULT 0, payout_eligibility_status text,
    payout_eligibility_reasons text[], payout_eligibility_checked_at timestamptz);
    CREATE FUNCTION worker_payout_verified(uuid) RETURNS boolean LANGUAGE sql AS $$ SELECT false $$;`);
  const file = readdirSync('drizzle/migrations').filter(f => f.endsWith('.sql')).sort().reverse()
    .find(f => /CREATE (OR REPLACE )?FUNCTION public\.worker_payout_check/.test(readFileSync(`drizzle/migrations/${f}`, 'utf8')));
  await db.exec(readFileSync(`drizzle/migrations/${file}`, 'utf8'));
});
afterAll(async () => db?.close());
beforeEach(async () => { await db.exec('TRUNCATE profiles'); });

const add = (account: string | null, environment: string) => db.query('INSERT INTO profiles(user_id,whop_account_id,whop_account_environment) VALUES($1,$2,$3)', [worker, account, environment]);
const check = async (account: string | null, operation: string, version = 0, fields: object = { country: 'IN', state: null, coordinate: true }) =>
  Number((await db.query<{ v: string }>('SELECT worker_payout_check($1,$2,$3,$4,$5) v', [worker, account, operation, version, JSON.stringify(fields)])).rows[0].v);
const state = async () => (await db.query<{ s: string }>('SELECT payout_account_state s FROM profiles')).rows[0].s;

it.each([['biz_oldtest', 'sandbox'], [null, 'sandbox']])('lets a worker with account %s start live setup straight after a status check', async (account, environment) => {
  await add(account, environment);
  const version = await check(account, 'begin');
  expect(version).toBe(1);
  expect(await check(account, 'empty', version)).toBe(1);
  expect(await state()).toBe('unknown');
  expect(await check(account, 'begin')).toBe(2);
});
it('never empties a live account check, and still allows only one check at a time', async () => {
  await add('biz_live', 'live');
  await check('biz_live', 'begin');
  await db.query("SELECT worker_payout_check($1,'biz_live','empty',1,'{}')", [worker]);
  expect(await state()).toBe('checking');
  expect(await check('biz_live', 'begin')).toBe(-1);
});
