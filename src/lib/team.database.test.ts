import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, expect, it } from 'vitest';

let db: PGlite;
const u = (n: number) => `00000000-0000-0000-0000-${String(n).padStart(12, '0')}`;
const admin = u(900);
const as = (id: string | null) => db.exec(`UPDATE whoami SET id = ${id ? `'${id}'` : 'NULL'}`);
const one = async <T,>(sql: string) => (await db.query<{ v: T }>(sql)).rows[0].v;
type Stats = { clients: number; freelancers: number; projects: number; campaign: { active: boolean; client_cap: number; worker_cap: number; client_awarded: number; worker_awarded: number } };
const stats = () => one<Stats>('SELECT community_stats() AS v');
beforeAll(async () => {
  db = new PGlite();
  await db.exec(`
    CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
    CREATE SCHEMA auth;
    CREATE TABLE whoami(id uuid); INSERT INTO whoami VALUES (NULL); GRANT SELECT ON whoami TO authenticated, anon;
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$SELECT id FROM public.whoami$$;
    GRANT USAGE ON SCHEMA auth TO authenticated, anon;
    CREATE TABLE auth.users(id uuid PRIMARY KEY, email_confirmed_at timestamptz);
    CREATE TYPE public.app_role AS ENUM ('client','worker');
    CREATE TABLE profiles(user_id uuid PRIMARY KEY, name text, email text, country text, terms_accepted_at timestamptz, banned_at timestamptz, access_revoked boolean DEFAULT false, plan text DEFAULT 'free', active_role public.app_role, created_at timestamptz DEFAULT now());
    CREATE TABLE push_config(id boolean PRIMARY KEY DEFAULT true, dispatch_token text, function_url text, email_function_url text);
    CREATE TABLE sent_welcome(id uuid, at timestamptz DEFAULT now());
    CREATE SCHEMA net;
    CREATE FUNCTION net.http_post(url text, body jsonb, headers jsonb, timeout_milliseconds integer) RETURNS bigint LANGUAGE sql AS $$INSERT INTO public.sent_welcome(id) VALUES ((body->>'id')::uuid); SELECT 1::bigint$$;
    INSERT INTO push_config VALUES (true, 'token', 'https://push.test', 'https://email.test');
    CREATE TABLE user_roles(user_id uuid, role public.app_role, created_at timestamptz DEFAULT now());
    CREATE TABLE user_team_roles(user_id uuid PRIMARY KEY, team_role text);
    CREATE TABLE tasks(id uuid PRIMARY KEY, client_id uuid, locked_by uuid, status text, paid_at timestamptz);
    CREATE TABLE admin_activity_log(id serial PRIMARY KEY, admin_id uuid NOT NULL, action_type text NOT NULL, target_type text NOT NULL, target_id uuid, details jsonb NOT NULL DEFAULT '{}', created_at timestamptz DEFAULT now());
    CREATE FUNCTION public.active_role(_user_id uuid) RETURNS public.app_role LANGUAGE sql STABLE AS $$SELECT coalesce(p.active_role, (SELECT r.role FROM public.user_roles r WHERE r.user_id = _user_id ORDER BY r.created_at, r.role LIMIT 1)) FROM public.profiles p WHERE p.user_id = _user_id$$;
    CREATE FUNCTION public.is_super_admin() RETURNS boolean LANGUAGE sql STABLE AS $$SELECT EXISTS(SELECT 1 FROM public.user_team_roles WHERE user_id=(SELECT id FROM public.whoami) AND team_role='super_admin')$$;
    INSERT INTO auth.users VALUES ('${admin}', now());
    INSERT INTO profiles(user_id, name, email, country, terms_accepted_at) VALUES ('${admin}', 'Owner', 'owner@private.test', 'IN', now());
    INSERT INTO user_roles(user_id, role) VALUES ('${admin}', 'client'), ('${admin}', 'worker');
    INSERT INTO user_team_roles VALUES ('${admin}', 'super_admin');
  `);
  for (const file of ['founding_members', 'founding_members_privileges', 'founding_programme']) await db.exec(readFileSync(new URL(`../../.lovable/sql/${file}.sql`, import.meta.url), 'utf8'));
  await db.exec(`
    CREATE TYPE team_role AS ENUM('super_admin','support','finance','moderator','verifier');
    ALTER TABLE user_team_roles ALTER COLUMN team_role TYPE team_role USING team_role::team_role,
      ADD updated_by uuid, ADD updated_at timestamptz;
    CREATE FUNCTION auth.role() RETURNS text LANGUAGE sql AS $$SELECT 'authenticated'::text$$;
    CREATE FUNCTION session_is_active() RETURNS boolean LANGUAGE sql AS $$SELECT true$$;
    CREATE FUNCTION session_is_assured() RETURNS boolean LANGUAGE sql AS $$SELECT true$$;
    CREATE ROLE authenticator;
    CREATE TABLE worker_notifications(worker_id uuid);
    CREATE TABLE platform_owner(user_id uuid);
    INSERT INTO platform_owner VALUES ('${admin}');
    CREATE FUNCTION admin_set_team_role(uuid,team_role) RETURNS void LANGUAGE sql AS $$ SELECT $$;
    CREATE TABLE auth.sessions(id uuid,user_id uuid,created_at timestamptz);
    CREATE TABLE auth.mfa_factors(user_id uuid,status text);
    CREATE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql AS $$ SELECT '{}'::jsonb $$;
    ALTER TABLE auth.users ADD email text, ADD created_at timestamptz DEFAULT now(), ADD last_sign_in_at timestamptz,
      ADD raw_app_meta_data jsonb, ADD raw_user_meta_data jsonb, ADD encrypted_password text;
    UPDATE auth.users SET email='owner@private.test';
    ALTER TABLE profiles ADD state text, ADD phone text, ADD skills text[], ADD work_categories text[],
      ADD other_tasks text, ADD agreed_to_terms boolean, ADD agreed_at timestamptz, ADD banned_reason text,
      ADD payment_method_on_file boolean, ADD deactivated_at timestamptz, ADD verification_status text,
      ADD last_seen_at timestamptz, ADD rating_avg numeric;
    ALTER TABLE user_roles ADD UNIQUE(user_id,role);
    INSERT INTO auth.users(id,email,raw_user_meta_data) VALUES ('${u(1)}','legacy@private.test','{"role":"client"}');
    INSERT INTO profiles(user_id,name,email,active_role,plan) VALUES ('${u(1)}','Legacy','legacy@private.test','worker','pro');
    INSERT INTO user_roles VALUES ('${u(1)}','client',now()),('${u(1)}','worker',now()+interval '1 day');
  `);
  const sql = (name:string) => readFileSync(new URL("../../drizzle/migrations/"+name+".sql",import.meta.url),"utf8");
  await db.exec(sql("0146_require_registration_state"));
  const switching = sql("0062_role_switch_remove_free_limits_suggestion_authors");
  await db.exec(switching.slice(switching.indexOf("CREATE FUNCTION public.switch_active_role"),switching.indexOf("GRANT EXECUTE ON FUNCTION public.switch_active_role")));
  const migration = sql("0173_team_and_membership");
  await db.exec(migration);
  await db.exec(migration);
  await db.exec(sql("0174_verify_signup_trigger"));
  await db.exec(sql("0174_verify_signup_trigger"));
  await db.exec(sql("0175_employee_request_checks"));
  await db.exec(sql("0175_employee_request_checks"));
},30000);
afterAll(async () => { await db.close(); });

it("keeps legacy plan and view, flags tied history and preserves owner", async () => {
  await as(admin);
  expect(await one("SELECT is_super_admin() v")).toBe(true);
  expect(await one("SELECT member_directory(_main=>'client',_role=>'worker',_plan=>'pro')->>'total' v")).toBe("1");
  expect(await one("SELECT member_directory(_main=>'review')->>'total' v")).toBe("1");
  await expect(db.exec("SELECT manage_employee('remove',to_jsonb(e)) FROM employees e")).rejects.toThrow(/Protected/);
});

it.each(["client","worker"])("locks original %s registration through switches", async role => {
  const id = u(role==="client"?2:3);
  await as(null);
  await db.exec(`INSERT INTO auth.users(id,email,email_confirmed_at,raw_user_meta_data)
    VALUES('${id}','${role}@private.test',now(),'{"role":"${role}","name":"Member","country":"US","state":"California","agreed_to_terms":true,"account_kind":"employee"}');
    UPDATE profiles SET terms_accepted_at=now() WHERE user_id='${id}';`);
  await as(id);
  const before=await stats();
  const membership = () => one(`SELECT membership_code v FROM founding_members WHERE user_id='${id}'`);
  const code=await membership();
  await db.exec("SELECT switch_active_role('worker'); SELECT switch_active_role('client'); SELECT switch_active_role('worker')");
  expect(await stats()).toEqual(before);
  expect(await membership()).toBe(code);
  expect(await one("SELECT main_role v FROM profiles WHERE user_id=auth.uid()")).toBe(role);
  expect(await one("SELECT is_admin() v")).toBe(false);
  await expect(db.exec("SELECT manage_employee('list')")).rejects.toThrow(/Super Admin/);
  await expect(db.exec("UPDATE profiles SET main_role=NULL WHERE user_id=auth.uid()")).rejects.toThrow(/permanent/);
});

it("provisions staff without marketplace records, gates activation and revokes access",async () => {
  await as(admin);
  const before=await stats();
  const id=await one<string>(`SELECT manage_employee('add','{"email":"support@private.test","assignment":"support","full_name":"Test"}')->>'id' v`);
  const act=(op:string)=>db.exec(`SELECT manage_employee('${op}','{"id":"${id}"}')`);
  await act("invite");
  await as(null);
  await db.exec(`INSERT INTO auth.users(id,email,email_confirmed_at,raw_app_meta_data)
    VALUES('${u(4)}','support@private.test',now(),'{"account_kind":"employee","employee_id":"${id}"}')`);
  await as(u(4));
  expect(await one("SELECT is_admin() v")).toBe(false);
  await db.exec("UPDATE auth.users SET encrypted_password='test-change' WHERE id=auth.uid()");
  expect(await one("SELECT current_team_role() v")).toBe("support");
  expect(await one("SELECT is_finance_admin() v")).toBe(false);
  expect(await one("SELECT EXISTS(SELECT FROM profiles WHERE user_id=auth.uid() UNION ALL SELECT FROM user_roles WHERE user_id=auth.uid()) v")).toBe(false);
  expect(await stats()).toEqual(before);
  await expect(db.exec("SELECT switch_active_role('client')")).rejects.toThrow();
  await expect(db.exec("SELECT set_config('request.path','/rpc/send_direct_message',true); SELECT check_request_access()")).rejects.toThrow(/team access/);
  await expect(db.exec("INSERT INTO user_roles VALUES(auth.uid(),'client')")).rejects.toThrow(/marketplace/);
  await expect(act("edit")).rejects.toThrow(/Super Admin/);
  await as(admin);
  await db.query("INSERT INTO worker_notifications VALUES($1)", [u(4)]);
  expect(await one("SELECT count(*)::int v FROM worker_notifications")).toBe(0);
  await act("suspend");
  await as(u(4));
  expect(await one("SELECT is_admin() v")).toBe(false);
  await as(admin);
  await act("reactivate");
  await as(u(4));
  expect(await one("SELECT is_admin() v")).toBe(false);
  expect(await one("SELECT count(*)::int v FROM employee_events")).toBeGreaterThanOrEqual(5);
});
