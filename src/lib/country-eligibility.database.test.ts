import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { countryRule, decideEligibility, STALE_LIMIT_MS, type CountryAnswer } from '../../supabase/functions/_shared/whop-country-eligibility';
import { COUNTRIES, statesForCountry } from './signup';

// The real migration in an in-memory database. Money, holds and Whop are stand-ins; nothing real is touched.
let db: PGlite;
const scalar = async <T>(sql: string, args: unknown[] = []) => (await db.query<{ v: T }>(sql, args)).rows[0].v;
const as = async (role: 'authenticated' | 'anon' | 'service_role', user: string | null = null) => { await db.exec('RESET ROLE'); await db.query("SELECT set_config('test.uid',$1,false),set_config('test.role',$2,false)", [user ?? '', role]); await db.exec(`SET ROLE ${role}`); };
const reset = async () => { await db.exec('RESET ROLE'); await db.query("SELECT set_config('test.uid','',false),set_config('test.role','',false)"); };

beforeAll(async () => {
  db = new PGlite();
  await db.exec(readFileSync('src/test/hourly/fixture.sql', 'utf8'));
  await db.exec(`CREATE FUNCTION auth.role() RETURNS text LANGUAGE sql STABLE AS $$ SELECT coalesce(current_setting('test.role',true),'') $$;
    GRANT USAGE ON SCHEMA auth,public TO anon,authenticated,service_role;
    ALTER TABLE profiles ALTER COLUMN whop_account_environment SET DEFAULT 'live',ADD COLUMN whop_live_account_confirmed boolean NOT NULL DEFAULT false,
      ADD CONSTRAINT profiles_whop_verification_status_check CHECK (whop_verification_status IN ('not_started','pending','manual_review','approved','rejected'));
    CREATE TABLE payout_requests(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),worker_id uuid,amount numeric,status text NOT NULL DEFAULT 'pending',payout_preference text,wallet_restored_at timestamptz);
    CREATE TABLE payout_ledger(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),payout_request_id uuid,worker_id uuid,entry_type text,from_status text,to_status text,amount numeric,wallet_delta numeric);
    CREATE TABLE quote_requests(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),client_id uuid,title text DEFAULT 'Brief',status text DEFAULT 'open',accepted_worker_id uuid);
    CREATE TABLE quote_messages(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),quote_request_id uuid,worker_id uuid,sender_id uuid,sender_name text,body text,quoted_amount numeric);
    CREATE TABLE quote_notifications(user_id uuid,quote_request_id uuid,worker_id uuid,kind text,title text,body text,read_at timestamptz,cleared_at timestamptz,created_at timestamptz,UNIQUE(user_id,quote_request_id,worker_id));
    CREATE TABLE verification_reminders(user_id uuid,reminder_date date,body text,UNIQUE(user_id,reminder_date));
    CREATE FUNCTION payout_reminder_period(_date date) RETURNS date LANGUAGE sql AS $$ SELECT _date $$;
    CREATE TABLE test_switches(money boolean,held boolean);INSERT INTO test_switches VALUES(true,false);
    CREATE FUNCTION require_live_money() RETURNS void LANGUAGE plpgsql SECURITY DEFINER AS $$ BEGIN IF NOT (SELECT money FROM public.test_switches) THEN RAISE EXCEPTION 'Live payments are paused'; END IF; END $$;
    CREATE FUNCTION assert_worker_financial_clearance(_id uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER AS $$ BEGIN IF (SELECT held FROM public.test_switches) THEN RAISE EXCEPTION 'A financial hold is active'; END IF; END $$;
    CREATE FUNCTION worker_available_earned_balance(_id uuid) RETURNS numeric LANGUAGE sql SECURITY DEFINER AS $$ SELECT wallet_balance FROM public.profiles WHERE user_id=_id $$;
    CREATE FUNCTION quote_access(_id uuid) RETURNS boolean LANGUAGE sql AS $$ SELECT true $$;
    CREATE FUNCTION client_quote_access(_id uuid) RETURNS boolean LANGUAGE sql AS $$ SELECT true $$;
    CREATE FUNCTION is_finance_admin() RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER AS $$ SELECT EXISTS(SELECT FROM public.user_team_roles WHERE user_id=auth.uid() AND team_role IN ('super_admin','finance')) $$;
    -- The hosted database lets every signed-in role reach profiles; the row policy allows reading one's own row only.
    GRANT ALL ON profiles TO anon,authenticated,service_role; GRANT SELECT ON user_roles,payout_requests TO authenticated,service_role;`);
  await db.exec(readFileSync('drizzle/migrations/0198_payout_country_eligibility.sql', 'utf8'));
}, 60_000);
afterAll(async () => { await db?.close(); });
beforeEach(async () => { await reset(); await db.exec("UPDATE test_switches SET money=true,held=false; DELETE FROM payout_country_checks"); for (const c of ['IN', 'NP', 'US', 'UA', 'BZ', 'MZ']) await answered(c, true); });

async function answered(country: string, any: boolean, age = '0 days') {
  await db.query(`INSERT INTO payout_country_checks(country,has_any,has_bank,last_outcome,answered_at,expires_at,attempted_at) VALUES($1,$2,$2,'answered',now()-$3::interval,now(),now())
    ON CONFLICT(country) DO UPDATE SET has_any=excluded.has_any,answered_at=excluded.answered_at,last_outcome='answered'`, [country, any, age]);
}
/** An existing worker whom Whop has approved, with a balance and a saved method. */
async function worker(country: string | null, state: string | null, over: Record<string, unknown> = {}) {
  const id = randomUUID(), row = { user_id: id, name: 'Worker', email: 'worker@example.test', country, state, wallet_balance: 50, whop_account_id: `biz_${id.slice(0, 8)}`, whop_live_account_confirmed: true, whop_verification_status: 'approved', identity_verification_status: 'verified', payout_method_saved_at: '2026-12-30T00:00:00Z', ...over };
  await reset();
  await db.query(`INSERT INTO profiles(${Object.keys(row).join(',')}) VALUES(${Object.keys(row).map((_, i) => `$${i + 1}`).join(',')})`, Object.values(row));
  await db.query("INSERT INTO user_roles(user_id,role) VALUES($1,'worker')", [id]);
  return id;
}
const mayTakeWork = (id: string) => scalar<boolean>('SELECT worker_payout_verified($1) v', [id]);

describe('One rule in the database and the server functions', () => {
  it('gives the same fixed answer for every sign-up country and every Ukrainian region', async () => {
    const places = COUNTRIES.flatMap(({ code }) => code === 'UA' ? [null, '', ' CRIMEA ', 'Autonomous Republic of Crimea', ...statesForCountry('UA')].map(state => [code, state]) : [[code, statesForCountry(code)[0]]]);
    for (const [country, state] of [...places, [null, null], ['India', null], [' mz ', null]]) expect(await scalar('SELECT payout_country_rule($1,$2) v', [country, state]), `${country} ${state}`).toEqual(countryRule(country, state));
  });
  it('agrees on empty, missing and old answers', async () => {
    const row = (any: boolean, age: number) => ({ has_any: any, answered_at: new Date(Date.now() - age).toISOString() }) as CountryAnswer;
    await answered('LR', false); await answered('IN', true, '6 days 23 hours'); await answered('NP', true, '7 days 1 hour'); await db.query("DELETE FROM payout_country_checks WHERE country='US'");
    for (const [country, state, expected, js] of [['LR', 'Bong', 'payout_unavailable', row(false, 0)], ['IN', null, 'eligible', row(true, STALE_LIMIT_MS - 3_600_000)], ['NP', null, 'verification_unavailable', row(true, STALE_LIMIT_MS + 3_600_000)], ['US', null, 'verification_unavailable', null], ['MZ', 'Gaza', 'kyc_unavailable', row(true, 0)], ['BZ', 'Cayo', 'eligible', row(true, 0)]] as const) {
      expect(await scalar('SELECT payout_country_status($1,$2) v', [country, state]), country).toBe(expected);
      expect(decideEligibility(country, state, js).eligibility, country).toBe(expected);
    }
  });
  it('offers exactly the sign-up regions the server accepts for Ukraine', async () => {
    for (const region of statesForCountry('UA')) expect(await scalar('SELECT valid_registration_state($1,$2) v', ['UA', region]), region).toBe(true);
    expect(await scalar("SELECT valid_registration_state('UA','Moscow') v")).toBe(false);
    expect(await scalar("SELECT valid_registration_state('IN','Karnataka') v")).toBe(true);
  });
});

describe('Taking new paid work', () => {
  it.each([['IN', 'Karnataka'], ['IN', null], ['NP', null], ['US', null], ['BZ', 'Cayo'], ['UA', 'Lviv']])('is open in %s %s', async (country, state) => expect(await mayTakeWork(await worker(country, state))).toBe(true));
  it.each([['MZ', 'Gaza'], ['VE', 'Zulia'], ['RU', 'Moscow'], ['UA', 'Crimea'], ['UA', 'kherson'], ['UA', null], [null, null], ['LR', 'Bong']])('is closed in %s %s', async (country, state) => { await answered('LR', false); await answered('VE', true); expect(await mayTakeWork(await worker(country, state))).toBe(false); });
  it('ignores a stored result: the country on the account decides', async () => expect(await mayTakeWork(await worker('MZ', 'Gaza', { payout_eligibility_status: 'eligible' }))).toBe(false));
  it('needs a saved payout method', async () => expect(await mayTakeWork(await worker('IN', 'Goa', { payout_method_saved_at: null }))).toBe(false));
  it.each(['not_started', 'pending', 'processing', 'manual_review', 'action_required', 'rejected'])("needs Whop's approval, not %s", async status => expect(await mayTakeWork(await worker('IN', 'Goa', { whop_verification_status: status }))).toBe(false));
  it('is closed for an account without the Worker role', async () => { const id = await worker('IN', 'Goa'); await db.query('DELETE FROM user_roles WHERE user_id=$1', [id]); expect(await mayTakeWork(id)).toBe(false); });
});

describe('Money and work that already exist', () => {
  it.each([['MZ', 'Gaza'], ['VE', 'Zulia'], ['UA', 'Crimea'], ['LR', 'Bong']])('a worker in %s %s can still withdraw an existing balance', async (country, state) => {
    const id = await worker(country, state, { payout_method_saved_at: null });
    await as('authenticated', id); await db.query('SELECT * FROM request_withdrawal(20)'); await reset();
    expect(Number(await scalar('SELECT wallet_balance v FROM profiles WHERE user_id=$1', [id]))).toBe(30);
  });
  it("keeps every earlier withdrawal check: Whop's approval, holds, the money switch and the balance", async () => {
    const id = await worker('IN', 'Goa'), refused = async (who: string, message: string, amount = 20) => { await as('authenticated', who); await expect(db.query('SELECT * FROM request_withdrawal($1)', [amount])).rejects.toThrow(message); await reset(); };
    await refused(await worker('IN', 'Goa', { whop_verification_status: 'pending' }), 'payout verification');
    await refused(id, 'exceeds', 51);
    await db.exec('UPDATE test_switches SET held=true'); await refused(id, 'hold');
    await db.exec('UPDATE test_switches SET money=false'); await refused(id, 'paused');
  });
  it('keeps an accepted quote conversation open but refuses new quote replies', async () => {
    const id = await worker('MZ', 'Gaza'), client = randomUUID();
    const mine = await scalar<string>("INSERT INTO quote_requests(client_id,status,accepted_worker_id) VALUES($1,'closed',$2) RETURNING id v", [client, id]), open = await scalar<string>('INSERT INTO quote_requests(client_id) VALUES($1) RETURNING id v', [client]);
    await as('authenticated', id);
    await db.query("SELECT send_quote_message($1,$2,'On my way')", [mine, id]);
    await expect(db.query("SELECT send_quote_message($1,$2,'Hello')", [open, id])).rejects.toThrow('payout verification');
    await reset();
  });
  it('sends no payout set-up reminder where payouts cannot be set up', async () => {
    const remind = async (country: string) => { const id = await worker(country, null, { whop_account_id: null, whop_verification_status: 'not_started' }); await as('authenticated', id); await db.query('SELECT sync_verification_reminder()'); await reset(); return scalar<number>('SELECT count(*)::int v FROM verification_reminders WHERE user_id=$1', [id]); };
    expect([await remind('MZ'), await remind('IN')]).toEqual([0, 1]);
  });
});

describe('Attempts to get round it', () => {
  it.each(['anon', 'authenticated'] as const)('%s cannot read or change the saved country answers', async role => {
    await as(role, randomUUID());
    for (const sql of ['SELECT * FROM payout_country_checks', "INSERT INTO payout_country_checks(country,has_any,last_outcome,answered_at) VALUES('SY',true,'answered',now())", 'UPDATE payout_country_checks SET has_any=true', 'DELETE FROM payout_country_checks']) await expect(db.query(sql), sql).rejects.toThrow('permission denied');
    await reset();
  });
  it('a member cannot write their own payout result, even with table access', async () => {
    const id = await worker('IN', 'Goa', { payout_method_saved_at: null });
    for (const role of ['authenticated', 'anon'] as const) {
      await as(role, id);
      for (const set of ["payout_method_saved_at=now()", "payout_eligibility_status='eligible'", "payout_eligibility_reasons='{x}'", 'payout_eligibility_checked_at=now()']) await expect(db.query(`UPDATE profiles SET ${set} WHERE user_id='${id}'`), set).rejects.toThrow('only by the payout check');
      await expect(db.query("INSERT INTO profiles(user_id,name,email,payout_method_saved_at) VALUES(gen_random_uuid(),'X','x@example.test',now())")).rejects.toThrow('only by the payout check');
    }
    await as('service_role'); await db.query('UPDATE profiles SET payout_method_saved_at=now() WHERE user_id=$1', [id]); await reset();
    expect(await mayTakeWork(id)).toBe(true);
  });
  it('a corrected country drops the old result', async () => { const id = await worker('IN', 'Goa', { payout_eligibility_status: 'eligible' }); await db.query("UPDATE profiles SET country='NP',state=NULL WHERE user_id=$1", [id]); expect(await scalar('SELECT payout_eligibility_status v FROM profiles WHERE user_id=$1', [id])).toBeNull(); });
  it('leaves the internal checks to the server', async () => {
    for (const fn of ['payout_country_rule(text,text)', 'payout_country_status(text,text)', 'worker_whop_approved(uuid)', 'guard_payout_eligibility()']) for (const role of ['anon', 'authenticated']) expect(await scalar('SELECT has_function_privilege($1,$2,\'EXECUTE\') v', [role, `public.${fn}`]), `${role} ${fn}`).toBe(false);
    expect(await scalar("SELECT has_function_privilege('anon','public.admin_payout_restricted_workers(integer)','EXECUTE') v")).toBe(false);
  });
});

it('shows finance staff the restricted workers, balances first, and nobody else', async () => {
  await db.exec('DELETE FROM profiles; DELETE FROM user_roles'); await answered('LR', false);
  const finance = randomUUID(), admin = randomUUID();
  await db.query("INSERT INTO user_team_roles(user_id,team_role) VALUES($1,'finance'),($2,'admin')", [finance, admin]);
  await worker('IN', 'Goa'); await worker('LR', 'Bong', { name: 'No balance', wallet_balance: 0 }); await worker('CU', 'Havana', { name: 'Has balance' }); await worker('ZW', 'Harare', { name: 'Not checked yet' });
  const client = await worker('SY', 'Homs', { name: 'Client only' }); await db.query("UPDATE user_roles SET role='client' WHERE user_id=$1", [client]);
  await as('authenticated', admin); await expect(db.query('SELECT admin_payout_restricted_workers(0)')).rejects.toThrow('Financial administrators only');
  await as('authenticated', finance);
  const list = await scalar<{ total: number; with_balance: number; workers: { name: string; reasons: string[] }[] }>('SELECT admin_payout_restricted_workers(0) v');
  await reset();
  expect(list).toMatchObject({ total: 2, with_balance: 1 });
  expect(list.workers.map(w => [w.name, w.reasons])).toEqual([['Has balance', ['kyc_unavailable', 'sanctioned']], ['No balance', ['payout_unavailable']]]);
});
