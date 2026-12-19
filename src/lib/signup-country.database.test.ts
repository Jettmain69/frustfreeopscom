import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, expect, it } from 'vitest';

let db: PGlite;
beforeAll(async () => {
  db = new PGlite();
  await db.exec(`
    CREATE SCHEMA auth;
    CREATE ROLE service_role;
    CREATE TYPE public.app_role AS ENUM ('client','worker');
    CREATE TABLE auth.users(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), email text, raw_user_meta_data jsonb);
    CREATE TABLE public.profiles(user_id uuid PRIMARY KEY, name text, email text, phone text, work_categories text[], skills text[], other_tasks text, country text, state text, agreed_to_terms boolean, agreed_at timestamptz);
    CREATE TABLE public.user_roles(user_id uuid, role public.app_role);
  `);
  const migration = readFileSync(new URL('../../.lovable/sql/required_registration_state.sql', import.meta.url), 'utf8');
  await db.exec(migration);
  await db.exec('CREATE TRIGGER create_profile AFTER INSERT ON auth.users FOR EACH ROW EXECUTE FUNCTION public.create_account_profile_and_role()');
});
afterAll(async () => { await db.close(); });
const register = (role: string, country: unknown, state: unknown = "Karnataka") => db.query<{ id: string }>(
  'INSERT INTO auth.users(email,raw_user_meta_data) VALUES ($1,$2::jsonb) RETURNING id',
  ['signup-test@example.com', JSON.stringify({ name: 'Test member', role, agreed_to_terms: true, country, state })],
);
it.each(['client', 'worker'])('refuses missing and invalid country for %s without creating a profile', async (role) => {
  const before = await db.query('SELECT count(*) FROM public.profiles');
  for (const country of [undefined, null, '', 'ZZ', 'India']) {
    await expect(register(role, country)).rejects.toThrow('Select a valid country');
  }
  expect((await db.query('SELECT count(*) FROM public.profiles')).rows).toEqual(before.rows);
});
it.each(['client', 'worker'])('persists India and the selected role for %s', async (role) => {
  const result = await register(role, 'IN');
  const profile = await db.query('SELECT country, state, agreed_to_terms FROM public.profiles WHERE user_id=$1', [result.rows[0].id]);
  expect(profile.rows).toEqual([{ country: 'IN', state: 'Karnataka', agreed_to_terms: true }]);
  const roles = await db.query('SELECT role FROM public.user_roles WHERE user_id=$1', [result.rows[0].id]);
  expect(roles.rows).toEqual([{ role }]);
});

it.each(['client', 'worker'])('refuses absent and mismatched states for %s atomically', async (role) => {
  const before = (await db.query('SELECT count(*) FROM auth.users')).rows;
  for (const state of [undefined, null, '', 'California', 'Not a state']) {
    // Explicit null also covers missing metadata; the default is only for other country tests.
    await expect(register(role, 'IN', state ?? null)).rejects.toThrow('Select a valid state');
  }
  expect((await db.query('SELECT count(*) FROM auth.users')).rows).toEqual(before);
  const result = await register(role, 'US', 'California');
  expect((await db.query('SELECT country,state FROM public.profiles WHERE user_id=$1', [result.rows[0].id])).rows).toEqual([{ country: 'US', state: 'California' }]);
});

it('saves District of Columbia for US registration', async () => {
  const result = await register('client', 'US', 'District of Columbia');
  expect((await db.query('SELECT state FROM public.profiles WHERE user_id=$1', [result.rows[0].id])).rows).toEqual([{ state: 'District of Columbia' }]);
});
