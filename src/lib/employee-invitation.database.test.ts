import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { teamCan } from './team-access';
import type { TeamRole } from './admin-users';

let db: PGlite;
const uid = (n: number) => `00000000-0000-0000-0000-${String(n).padStart(12, '0')}`;
const owner = uid(1), employee = uid(2), identity = uid(3);
const sql = (name: string) => readFileSync(new URL(`../../drizzle/migrations/${name}.sql`, import.meta.url), 'utf8');
const definition = (source: string, name: string) => {
  const start = source.indexOf(`CREATE OR REPLACE FUNCTION public.${name}(`);
  if (start < 0) throw new Error(`Missing function ${name}`);
  const end = source.indexOf('$$;', start);
  if (end < 0) throw new Error(`Missing function end ${name}`);
  return source.slice(start, end + 3);
};
const one = async <T,>(query: string) => (await db.query<{ value: T }>(query)).rows[0].value;
const as = (id: string) => db.exec(`SELECT set_config('test.uid','${id}',false);`);
beforeAll(async () => {
  db = new PGlite();
  await db.exec(`
    CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
    CREATE SCHEMA auth;
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$SELECT nullif(current_setting('test.uid',true),'')::uuid$$;
    CREATE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql STABLE AS $$SELECT coalesce(nullif(current_setting('test.jwt',true),''),'{}')::jsonb$$;
    CREATE TYPE team_role AS ENUM('super_admin','admin','support','moderator','finance','verifier');
    CREATE TYPE app_role AS ENUM('client','worker');
    CREATE TABLE auth.users(id uuid PRIMARY KEY,email text,email_confirmed_at timestamptz,last_sign_in_at timestamptz,encrypted_password text,raw_app_meta_data jsonb);
    CREATE TABLE auth.sessions(id uuid,user_id uuid,created_at timestamptz);
    CREATE TABLE auth.mfa_factors(user_id uuid,status text);
    CREATE TABLE profiles(user_id uuid PRIMARY KEY,name text,main_role app_role,access_revoked boolean DEFAULT false,banned_at timestamptz,deactivated_at timestamptz);
    CREATE TABLE user_roles(user_id uuid,role app_role);
    CREATE TABLE user_team_roles(user_id uuid PRIMARY KEY,team_role team_role,updated_by uuid,updated_at timestamptz);
    CREATE TABLE platform_owner(user_id uuid);
    CREATE TABLE employees(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),user_id uuid UNIQUE,email text UNIQUE,full_name text,department text,assignment team_role,linked boolean DEFAULT false,status text,invited_at timestamptz,revoked_at timestamptz,created_by uuid,invitation_result text,invitation_detail text,invitation_attempt uuid,invitation_attempt_at timestamptz);
    CREATE TABLE employee_events(id bigint GENERATED ALWAYS AS IDENTITY,actor uuid,employee uuid,occurred_at timestamptz DEFAULT clock_timestamp(),previous jsonb,updated jsonb);
    CREATE FUNCTION public.assert_workspace_access() RETURNS void LANGUAGE plpgsql AS $$BEGIN IF current_setting('test.session',true)='denied' THEN RAISE EXCEPTION 'Session ended'; END IF; END$$;
    INSERT INTO auth.users(id,email,email_confirmed_at) VALUES('${owner}','owner@private.test',now());
    INSERT INTO user_team_roles(user_id,team_role) VALUES('${owner}','super_admin');
    INSERT INTO platform_owner VALUES('${owner}');
    INSERT INTO employees(id,email,full_name,assignment,status) VALUES('${employee}','new.hire@private.test','New hire','support','pending');
  `);
  const original = sql('0184_team_and_membership');
  for (const fn of ['current_team_role','is_super_admin','employee_sync','manage_employee']) await db.exec(definition(original, fn));
  await db.exec(`CREATE TRIGGER employee_sync AFTER INSERT OR UPDATE ON employees FOR EACH ROW EXECUTE FUNCTION employee_sync();
    REVOKE ALL ON FUNCTION manage_employee(text,jsonb) FROM PUBLIC,anon;
    GRANT EXECUTE ON FUNCTION manage_employee(text,jsonb) TO authenticated;`);
  const capabilities = sql('0187_team_capabilities_and_personal_messages');
  await db.exec(definition(capabilities, 'team_can'));
  const access = sql('0193_team_section_access');
  await db.exec(access.slice(access.indexOf('CREATE OR REPLACE FUNCTION public.team_can('), access.indexOf('$function$;') + 11));
  const browse = sql('0194_team_view_only_browse');
  await db.exec(browse.slice(browse.indexOf('CREATE OR REPLACE FUNCTION public.team_can('), browse.indexOf('$function$;') + 11));
  await db.exec(capabilities.slice(capabilities.indexOf('DO $invite$'),capabilities.indexOf("NOTIFY pgrst,'reload schema';",capabilities.indexOf('DO $invite$'))));
  await db.exec(sql('0189_employee_invitation_retry_guards'));
  await db.exec(sql('0190_employee_activity_lookup'));
  await db.exec(sql('0191_restore_revoked_employee_invitation'));
  await db.exec('CREATE TRIGGER employee_password AFTER UPDATE OF encrypted_password ON auth.users FOR EACH ROW EXECUTE FUNCTION finish_employee_setup();');
}, 30_000);
afterAll(async () => { await db?.close(); });

it('refuses unauthorised employee management and prevents owner removal', async () => {
  await as(identity);
  await expect(db.exec(`SELECT manage_employee('invite','{"id":"${employee}"}')`)).rejects.toThrow('Super Admin required');
  await as(owner);
  await db.exec(`INSERT INTO employees(user_id,email,full_name,assignment,linked,status) VALUES('${owner}','owner@private.test','Owner','super_admin',true,'active');`);
  await expect(db.exec(`SELECT manage_employee('remove',jsonb_build_object('id',id)) FROM employees WHERE user_id='${owner}'`)).rejects.toThrow('Protected');
});
it('reserves the attempt without claiming an accepted request and blocks duplicate provisioning clicks', async () => {
  await as(owner);
  await db.exec(`SELECT manage_employee('invite','{"id":"${employee}"}');`);
  expect(await one(`SELECT invitation_result value FROM employees WHERE id='${employee}'`)).toBe('requesting');
  expect(await one(`SELECT invited_at IS NULL value FROM employees WHERE id='${employee}'`)).toBe(true);
  await expect(db.exec(`SELECT manage_employee('invite','{"id":"${employee}"}')`)).rejects.toThrow('already in progress');
  await db.exec(`SELECT employee_delivery_result('${employee}',invitation_attempt,'provisioned',NULL) FROM employees WHERE id='${employee}';`);
  await expect(db.exec(`SELECT manage_employee('invite','{"id":"${employee}"}')`)).rejects.toThrow('already in progress');
});
it('records a failed attempt, permits safe retry, and refuses a stale outcome', async () => {
  await as(owner);
  const attempt = await one<string>(`SELECT invitation_attempt::text value FROM employees WHERE id='${employee}'`);
  await db.exec(`SELECT employee_delivery_result('${employee}','${attempt}','failed','provisioning: code=provider_error');
    SELECT manage_employee('invite','{"id":"${employee}"}');`);
  expect(await one(`SELECT invitation_attempt::text value FROM employees WHERE id='${employee}'`)).not.toBe(attempt);
  await expect(db.exec(`SELECT employee_delivery_result('${employee}','${attempt}','accepted',NULL)`)).rejects.toThrow('no longer current');
  expect(await one(`SELECT count(*)::integer value FROM employee_events WHERE employee='${employee}'`)).toBeGreaterThanOrEqual(4);
});
it('invites any pending employee address chosen by a Super Admin', async () => {
  await as(owner);
  await db.exec(`INSERT INTO employees(id,email,full_name,assignment,status) VALUES('${uid(4)}','another@private.test','Other','support','pending');
    SELECT manage_employee('invite','{"id":"${uid(4)}"}');`);
  expect(await one(`SELECT invitation_result value FROM employees WHERE id='${uid(4)}'`)).toBe('requesting');
});
it('restores a revoked invitation to pending with no recorded outcome, for Super Admins only', async () => {
  await as(owner);
  await expect(db.exec(`SELECT manage_employee('restore','{"id":"${uid(4)}"}')`)).rejects.toThrow('Invalid employee transition');
  await db.exec(`UPDATE employees SET invitation_result='accepted',invited_at=now() WHERE id='${uid(4)}';
    SELECT manage_employee('revoke','{"id":"${uid(4)}"}');`);
  expect(await one(`SELECT status value FROM employees WHERE id='${uid(4)}'`)).toBe('revoked');
  await as(identity);
  await expect(db.exec(`SELECT manage_employee('restore','{"id":"${uid(4)}"}')`)).rejects.toThrow('Super Admin required');
  await as(owner);
  await db.exec(`SELECT manage_employee('restore','{"id":"${uid(4)}"}');`);
  expect(await one(`SELECT status value FROM employees WHERE id='${uid(4)}'`)).toBe('pending');
  expect(await one(`SELECT invitation_result IS NULL value FROM employees WHERE id='${uid(4)}'`)).toBe(true);
  expect(await one(`SELECT count(*)::integer value FROM employees WHERE email='another@private.test'`)).toBe(1);
  expect(await one(`SELECT count(*)::integer value FROM user_team_roles WHERE user_id IN (SELECT user_id FROM employees WHERE id='${uid(4)}')`)).toBe(0);
});
it('only activates after a recorded accepted request for the exact dedicated identity', async () => {
  await db.exec(`INSERT INTO auth.users(id,email,email_confirmed_at,encrypted_password,raw_app_meta_data) VALUES('${identity}','new.hire@private.test',now(),'initial',jsonb_build_object('account_kind','employee','employee_id','${employee}'));
    UPDATE employees SET user_id='${identity}',invited_at=now(),invitation_result='unconfirmed' WHERE id='${employee}';
    UPDATE auth.users SET encrypted_password='not-accepted-yet' WHERE id='${identity}';`);
  expect(await one(`SELECT status value FROM employees WHERE id='${employee}'`)).toBe('pending');
  await db.exec(`UPDATE employees SET invitation_result='accepted' WHERE id='${employee}';
    UPDATE auth.users SET encrypted_password='confirmed-password-change' WHERE id='${identity}';`);
  expect(await one(`SELECT status value FROM employees WHERE id='${employee}'`)).toBe('active');
  expect(await one(`SELECT team_role value FROM user_team_roles WHERE user_id='${identity}'`)).toBe('support');
  expect(await one(`SELECT count(*)::integer value FROM profiles WHERE user_id='${identity}'`)).toBe(0);
  expect(await one(`SELECT count(*)::integer value FROM user_roles WHERE user_id='${identity}'`)).toBe(0);
});
it('removes dedicated staff permissions immediately and rejects suspended sessions', async () => {
  await as(owner);
  await db.exec(`SELECT manage_employee('suspend','{"id":"${employee}"}');`);
  await as(identity);
  expect(await one('SELECT current_team_role() value')).toBe(null);
  expect(await one(`SELECT team_can('messages') value`)).toBe(false);
  await as(owner);
  await db.exec(`SELECT manage_employee('reactivate','{"id":"${employee}"}');`);
  await as(identity);
  expect(await one('SELECT current_team_role() value')).toBe(null);
});
it('keeps a linked marketplace profile and original role when staff access is removed', async () => {
  const member = uid(5), record = uid(6);
  await as(owner);
  await db.exec(`INSERT INTO auth.users(id,email,email_confirmed_at) VALUES('${member}','linked@private.test',now());
    INSERT INTO profiles(user_id,name,main_role) VALUES('${member}','Linked member','worker');
    INSERT INTO user_roles VALUES('${member}','worker');
    INSERT INTO employees(id,user_id,email,full_name,assignment,linked,status) VALUES('${record}','${member}','linked@private.test','Linked member','support',true,'active');
    INSERT INTO auth.sessions VALUES('${uid(7)}','${member}',now());
    SELECT manage_employee('remove','{"id":"${record}"}');`);
  expect(await one(`SELECT main_role value FROM profiles WHERE user_id='${member}'`)).toBe('worker');
  expect(await one(`SELECT count(*)::integer value FROM user_roles WHERE user_id='${member}'`)).toBe(1);
  expect(await one(`SELECT count(*)::integer value FROM auth.sessions WHERE user_id='${member}'`)).toBe(1);
  expect(await one(`SELECT count(*)::integer value FROM user_team_roles WHERE user_id='${member}'`)).toBe(0);
});
it('restricts audit reads and outcome writes to their authorised roles', async () => {
  await as(identity);
  await expect(db.exec(`SELECT admin_employee_activity('${employee}')`)).rejects.toThrow('Super Admin required');
  await db.exec('SET ROLE authenticated;');
  expect(await one(`SELECT has_function_privilege(current_user,'public.employee_delivery_result(uuid,uuid,text,text)','EXECUTE') value`)).toBe(false);
  await db.exec('RESET ROLE;');
  await as(owner);
  const result = await one<{total: number;entries: unknown[]}>(`SELECT admin_employee_activity('${employee}') value`);
  expect(result.total).toBeGreaterThan(0);
  expect(JSON.stringify(result.entries)).not.toContain('new.hire@');
  await db.exec(`SELECT set_config('test.session','denied',false);`);
  await expect(db.exec(`SELECT admin_employee_activity('${employee}')`)).rejects.toThrow('Session ended');
  await db.exec(`SELECT set_config('test.session','',false);`);
});
it('keeps the UI capability matrix equal to the real server function for every designation', async () => {
  const operations = ['directory','reports','support','messages','tasks','waitlist','activity','finance','disputes','founding','payouts','support_read','messages_read','unknown'];
  for (const designation of ['super_admin','admin','support','moderator','finance','verifier'] as TeamRole[]) {
    const id = uid(100 + ['super_admin','admin','support','moderator','finance','verifier'].indexOf(designation));
    await db.exec(`INSERT INTO user_team_roles(user_id,team_role) VALUES('${id}','${designation}');`);
    await as(id);
    for (const operation of operations) expect(await one(`SELECT team_can('${operation}') value`)).toBe(teamCan(designation, operation));
  }
});
it('binds an invited employee account whose app metadata arrives after the insert, and still refuses a sign-up without Terms', async () => {
  const source = sql('0184_team_and_membership');
  const start = source.indexOf('CREATE OR REPLACE FUNCTION public.create_account_profile_and_role()');
  const end = source.indexOf('$function$;', start);
  expect(start).toBeGreaterThanOrEqual(0); expect(end).toBeGreaterThan(start);
  await db.exec(`ALTER TABLE auth.users ADD COLUMN raw_user_meta_data jsonb;${source.slice(start, end + 11)}`);
  await db.exec(sql('0192_employee_account_bound_at_commit'));
  const hire = uid(8), account = uid(9);
  await db.exec(`INSERT INTO employees(id,email,full_name,assignment,status) VALUES('${hire}','second.hire@private.test','New hire','admin','pending');`);
  // The provider inserts the row with provider-only metadata, then writes app metadata before committing.
  await db.exec(`BEGIN;
    INSERT INTO auth.users(id,email,raw_app_meta_data) VALUES('${account}','second.hire@private.test','{"provider":"email"}');
    UPDATE auth.users SET raw_app_meta_data=raw_app_meta_data||jsonb_build_object('account_kind','employee','employee_id','${hire}') WHERE id='${account}';
    COMMIT;`);
  expect(await one(`SELECT user_id::text value FROM employees WHERE id='${hire}'`)).toBe(account);
  expect(await one(`SELECT status value FROM employees WHERE id='${hire}'`)).toBe('pending');
  expect(await one(`SELECT count(*)::integer value FROM profiles WHERE user_id='${account}'`)).toBe(0);
  expect(await one(`SELECT count(*)::integer value FROM user_roles WHERE user_id='${account}'`)).toBe(0);
  await expect(db.exec(`INSERT INTO auth.users(id,email,raw_app_meta_data,raw_user_meta_data) VALUES('${uid(10)}','member@private.test','{"provider":"email"}','{"account_kind":"employee","employee_id":"${hire}"}');`)).rejects.toThrow('You must agree');
  await expect(db.exec(`INSERT INTO auth.users(id,email,raw_app_meta_data) VALUES('${uid(11)}','second.hire@private.test',jsonb_build_object('account_kind','employee','employee_id','${hire}'));`)).rejects.toThrow('Invalid employee reservation');
  expect(await one(`SELECT count(*)::integer value FROM auth.users WHERE id IN ('${uid(10)}','${uid(11)}')`)).toBe(0);
});
it('keeps a team-only account view-only outside the Admin panel while leaving marketplace members untouched', async () => {
  const browse = sql('0194_team_view_only_browse');
  const start = browse.indexOf('CREATE OR REPLACE FUNCTION public.check_request_access(');
  await db.exec(`
    CREATE OR REPLACE FUNCTION auth.role() RETURNS text LANGUAGE sql STABLE AS $$SELECT 'authenticated'$$;
    CREATE OR REPLACE FUNCTION public.session_is_active() RETURNS boolean LANGUAGE sql STABLE AS $$SELECT true$$;
    CREATE OR REPLACE FUNCTION public.session_is_assured() RETURNS boolean LANGUAGE sql STABLE AS $$SELECT true$$;
  `);
  await db.exec(browse.slice(start, browse.indexOf('$function$;', start) + 11));
  const viewer = uid(300), member = uid(301);
  await db.exec(`INSERT INTO employees(id,user_id,email,full_name,assignment,status,linked) VALUES('${uid(302)}','${viewer}','finance.viewer@private.test','Finance viewer','finance','active',false);
    INSERT INTO user_team_roles(user_id,team_role) VALUES('${viewer}','finance') ON CONFLICT (user_id) DO NOTHING;`);
  const request = (method: string, path: string) => db.exec(`SELECT set_config('request.method','${method}',false), set_config('request.path','${path}',false); SELECT public.check_request_access();`);
  await as(viewer);
  expect(await one(`SELECT current_team_role()::text value`)).toBe('finance');
  for (const [method, path] of [['GET', '/hidden_tasks'], ['HEAD', '/hidden_tasks'], ['POST', '/rpc/open_task_board'], ['POST', '/rpc/quote_center'], ['POST', '/rpc/connecting_overview'], ['POST', '/rpc/admin_support_tickets'], ['PATCH', '/reports']]) await request(method, path);
  for (const [method, path] of [['POST', '/hidden_tasks'], ['DELETE', '/hidden_tasks'], ['POST', '/suggestions'], ['POST', '/support_tickets'], ['PATCH', '/profiles'], ['POST', '/reports'], ['DELETE', '/reports']]) await expect(request(method, path)).rejects.toThrow('cannot change it');
  for (const path of ['/rpc/start_task_negotiation', '/rpc/send_quote_message', '/rpc/join_dto_waitlist', '/rpc/request_withdrawal']) await expect(request('POST', path)).rejects.toThrow('Activate a personal marketplace profile');
  await as(member);
  for (const [method, path] of [['POST', '/hidden_tasks'], ['POST', '/suggestions'], ['POST', '/rpc/start_task_negotiation']]) await request(method, path);
});
