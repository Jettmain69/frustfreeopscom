import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { beforeAll, afterAll, expect, it } from 'vitest';

let db: PGlite;
const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
async function asUser(n: number) {
  await db.exec('RESET ROLE');
  await db.query("SELECT set_config('app.user_id',$1,false)", [id(n)]);
  await db.exec('SET ROLE authenticated');
}
async function directory(role = 'all', verification = 'all', sort = 'newest', page = 0, all = false) {
  const result = await db.query<{ result: { total: number; can_manage_team: boolean; users: { user_id: string; role: string; team_role: string | null; worker_stage: string | null; verification_status: string; rating_avg: number }[] } }>('SELECT public.admin_users(\'\',$1,$2,$3,$4,$5) AS result', [role, verification, sort, page, all]);
  return result.rows[0].result;
}
beforeAll(async () => {
  db = new PGlite();
  await db.exec(`
    CREATE ROLE authenticated; CREATE ROLE anon; CREATE ROLE service_role;
    CREATE SCHEMA auth;
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('app.user_id',true),'')::uuid $$;
    GRANT USAGE ON SCHEMA auth TO authenticated,anon;
    CREATE TYPE public.app_role AS ENUM ('client','worker');
    CREATE TABLE auth.users(id uuid PRIMARY KEY,email text,created_at timestamptz);
    CREATE TABLE public.profiles(user_id uuid PRIMARY KEY,name text,email text,verification_status text,worker_stage text,rating_avg numeric);
    CREATE TABLE public.user_roles(user_id uuid PRIMARY KEY,role public.app_role);
    CREATE TABLE public.admin_emails(email text);
    INSERT INTO auth.users SELECT ('00000000-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid,'account'||n||'@example.com','2026-11-01'::timestamptz+n*interval '1 hour' FROM generate_series(1,32) n;
    INSERT INTO public.profiles SELECT id,'Account '||email,email,CASE WHEN right(email,14)='32@example.com' THEN 'verified' ELSE 'unverified' END,'pending_qualification',4.5 FROM auth.users WHERE email<>'account31@example.com';
    UPDATE public.profiles SET verification_status='verified' WHERE user_id='${id(2)}';
    INSERT INTO public.user_roles SELECT id,CASE WHEN email='account1@example.com' THEN 'client'::public.app_role ELSE 'worker'::public.app_role END FROM auth.users;
    INSERT INTO public.admin_emails VALUES('account1@example.com');
  `);
  await db.exec(readFileSync(new URL('../../drizzle/migrations/0030_admin_team_roles_and_user_directory.sql', import.meta.url), 'utf8'));
}, 30000);
afterAll(async () => { await db?.close(); });

it('preserves the existing administrator as super-admin and keeps Client/Worker separate', async () => {
  await asUser(1);
  const result = await directory();
  expect(result.can_manage_team).toBe(true);
  const all = await directory('client', 'all', 'newest', 0, true);
  expect(all.users[0].role).toBe('client');
  expect(all.users[0].team_role).toBe('super_admin');
});
it('only super-admins can assign every supported team role, including accounts without profiles', async () => {
  for (const role of ['super_admin', 'support', 'verifier', 'moderator']) {
    await asUser(1);
    await db.query('SELECT public.admin_set_team_role($1,$2)', [id(31), role]);
    await asUser(31);
    expect((await db.query<{ allowed: boolean }>('SELECT public.is_admin() AS allowed')).rows[0].allowed).toBe(true);
    expect((await directory()).can_manage_team).toBe(role === 'super_admin');
    if (role !== 'super_admin') await expect(db.query('SELECT public.admin_set_team_role($1,\'super_admin\')', [id(3)])).rejects.toThrow('Super-admins only');
  }
  await asUser(1);
  await db.query('SELECT public.admin_set_team_role($1,NULL)', [id(31)]);
});
it('ordinary workers cannot list accounts or grant themselves admin access', async () => {
  await asUser(3);
  await expect(directory()).rejects.toThrow('Admins only');
  await expect(db.query('SELECT public.admin_set_team_role($1,\'super_admin\')', [id(3)])).rejects.toThrow('Super-admins only');
  await expect(db.query('INSERT INTO public.user_team_roles(user_id,team_role) VALUES($1,\'super_admin\')', [id(3)])).rejects.toThrow('permission denied');
  await expect(db.query('SELECT public.admin_set_admin($1,true)', [id(3)])).rejects.toThrow('Use super-admin');
});
it('super-admins cannot revoke their own access', async () => {
  await asUser(1);
  await expect(db.query('SELECT public.admin_set_team_role($1,NULL)', [id(1)])).rejects.toThrow('own super-admin');
  await expect(db.query('SELECT public.admin_set_team_role($1,\'support\')', [id(1)])).rejects.toThrow('own super-admin');
});
it('uses team roles rather than the retired email list for access', async () => {
  await db.exec('RESET ROLE');
  await db.exec("INSERT INTO public.admin_emails VALUES('account3@example.com')");
  await asUser(3);
  expect((await db.query<{ allowed: boolean }>('SELECT public.is_admin() AS allowed')).rows[0].allowed).toBe(false);
});
it('lists every account and exports all 32 matches rather than one 25-account page', async () => {
  await asUser(1);
  expect((await directory()).users).toHaveLength(25);
  expect((await directory('all', 'all', 'newest', 1)).users).toHaveLength(7);
  const all = await directory('all', 'all', 'newest', 1, true);
  expect(all.total).toBe(32);
  expect(all.users).toHaveLength(32);
  expect(all.users.some(u => u.user_id === id(31))).toBe(true);
});
it('filters by role and verification and sorts oldest/newest, role and verification', async () => {
  await asUser(1);
  const result = await directory('worker', 'verified', 'oldest', 0, true);
  expect(result.users.some(u => u.user_id === id(2))).toBe(true);
  expect(result.users.every(u => u.role === 'worker' && u.verification_status === 'verified')).toBe(true);
  expect((await directory('all', 'all', 'oldest')).users[0].user_id).toBe(id(1));
  expect((await directory()).users[0].user_id).toBe(id(32));
  expect((await directory('all', 'all', 'role')).users[0].role).toBe('client');
  expect((await directory('all', 'all', 'verification')).users[0].verification_status).toBe('unverified');
});
it('rejects anonymous directory reads and team-role assignments', async () => {
  await db.exec('RESET ROLE; SET ROLE anon');
  await expect(directory()).rejects.toThrow('permission denied');
  await expect(db.query('SELECT public.admin_set_team_role($1,\'support\')', [id(3)])).rejects.toThrow('permission denied');
});
it('separates unverified and pending clients without including verified clients or workers', async () => {
  await db.exec('RESET ROLE');
  await db.query("UPDATE public.user_roles SET role='client' WHERE user_id IN ($1,$2)", [id(2), id(4)]);
  await db.query("UPDATE public.profiles SET verification_status='pending' WHERE user_id=$1", [id(4)]);
  await asUser(1);
  const unverified = await directory('client', 'unverified');
  const pending = await directory('client', 'pending');
  expect(unverified.total).toBe(1);
  expect(unverified.users.map(user => user.user_id)).toEqual([id(1)]);
  expect(pending.total).toBe(1);
  expect(pending.users.map(user => user.user_id)).toEqual([id(4)]);
  expect([...unverified.users, ...pending.users].some(user => user.user_id === id(2))).toBe(false);
});