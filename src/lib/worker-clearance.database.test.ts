import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, beforeEach, expect, it } from 'vitest';

// Execute the released SQL rules in isolation, never against production records.
let db: PGlite;
const worker = '11111111-1111-4111-8111-111111111111';
beforeAll(async () => {
  db = new PGlite();
  await db.exec(`
    CREATE TABLE profiles(user_id uuid PRIMARY KEY, approved boolean DEFAULT true,
      whop_account_id text DEFAULT 'biz_fixture', payout_account_state text DEFAULT 'active',
      payout_method_status text DEFAULT 'created', payout_check_started_at timestamptz DEFAULT now(),
      payout_method_saved_at timestamptz DEFAULT now(), country text DEFAULT 'IN', state text);
    CREATE TABLE tasks(id uuid PRIMARY KEY, financial_environment text DEFAULT 'live', locked_by uuid, status text DEFAULT 'open');
    CREATE TABLE quote_requests(id uuid PRIMARY KEY, accepted_worker_id uuid);
    CREATE TABLE whop_financial_holds(reference text, active boolean, scope text, worker_id uuid, task_id uuid);
    CREATE FUNCTION worker_whop_approved(uuid) RETURNS boolean LANGUAGE sql AS $$ SELECT approved FROM public.profiles WHERE user_id=$1 $$;
    CREATE FUNCTION payout_country_status(text,text) RETURNS text LANGUAGE sql AS $$ SELECT CASE WHEN $1='IN' THEN 'eligible' ELSE 'country_restricted' END $$;
  `);
  const migration = readFileSync('drizzle/migrations/0199_worker_payout_checks.sql', 'utf8');
  for (const start of ['CREATE OR REPLACE FUNCTION public.worker_payout_verified', 'CREATE FUNCTION public.guard_new_worker_assignment']) {
    const statement = migration.slice(migration.indexOf(start));
    await db.exec(statement.slice(0, statement.indexOf('$$;') + 3));
  }
  await db.exec(`CREATE TRIGGER guard_new_worker_assignment BEFORE INSERT OR UPDATE OF locked_by ON tasks
    FOR EACH ROW EXECUTE FUNCTION guard_new_worker_assignment();
    CREATE TRIGGER guard_quote_assignment BEFORE INSERT OR UPDATE OF accepted_worker_id ON quote_requests
    FOR EACH ROW EXECUTE FUNCTION guard_new_worker_assignment();`);
});
afterAll(async () => db?.close());
beforeEach(async () => {
  await db.exec('TRUNCATE profiles,tasks,quote_requests,whop_financial_holds');
  await db.query('INSERT INTO profiles(user_id) VALUES($1)', [worker]);
});
const eligible = async () => (await db.query<{ ok: boolean }>('SELECT worker_payout_verified($1) ok', [worker])).rows[0].ok;

it.each(['created', 'active'])('accepts a fresh provider-approved %s payout method', async status => {
  await db.query('UPDATE profiles SET payout_method_status=$1', [status]);
  expect(await eligible()).toBe(true);
});
it.each(['broken', 'rejected', 'expired', 'unknown', null])('rejects %s methods at the SQL eligibility boundary', async status => {
  await db.query('UPDATE profiles SET payout_method_status=$1', [status]);
  expect(await eligible()).toBe(false);
});
it('rejects stale evidence and a method timestamp older than its current check', async () => {
  await db.exec("UPDATE profiles SET payout_check_started_at=now()-interval '10 minutes'");
  expect(await eligible()).toBe(false);
  await db.exec("UPDATE profiles SET payout_check_started_at=now(),payout_method_saved_at=now()-interval '1 minute'");
  expect(await eligible()).toBe(false);
});
it('does not qualify a restricted country or an unapproved identity', async () => {
  await db.exec("UPDATE profiles SET country='AF'");
  expect(await eligible()).toBe(false);
  await db.exec("UPDATE profiles SET country='IN',approved=false");
  expect(await eligible()).toBe(false);
});
it('rejects deleted accounts and independent worker holds', async () => {
  await db.exec("UPDATE profiles SET payout_account_state='deleted'");
  expect(await eligible()).toBe(false);
  await db.exec("UPDATE profiles SET payout_account_state='active'");
  await db.query("INSERT INTO whop_financial_holds(reference,active,scope,worker_id) VALUES('provider:dspt_fixture',true,'worker',$1)", [worker]);
  expect(await eligible()).toBe(false);
});
it('enforces current clearance on both new task and quote assignments', async () => {
  await db.exec("UPDATE profiles SET payout_account_state='restricted'");
  await expect(db.query("INSERT INTO tasks(id,locked_by) VALUES('22222222-2222-4222-8222-222222222222',$1)", [worker])).rejects.toThrow('Current worker payout clearance required');
  await expect(db.query("INSERT INTO quote_requests(id,accepted_worker_id) VALUES('33333333-3333-4333-8333-333333333333',$1)", [worker])).rejects.toThrow('Current worker payout clearance required');
});
it('preserves existing assignments when subsequent status changes occur', async () => {
  await db.query("INSERT INTO tasks(id,locked_by) VALUES('22222222-2222-4222-8222-222222222222',$1)", [worker]);
  await db.exec("UPDATE profiles SET payout_account_state='restricted'");
  await expect(db.exec("UPDATE tasks SET status='submitted',locked_by=locked_by")).resolves.toBeDefined();
});